import { spawn, type ChildProcess } from "node:child_process";
import type { Server } from "node:http";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

const enabled = process.env.RUN_INTEGRATION === "1";

describe.skipIf(!enabled)("SEND_EMAIL integration", () => {
  it("submits a job and waits until the row is completed", async () => {
    const { createApp } = await import("../src/app.js");
    const { prisma } = await import("../src/config/database.js");
    const { disconnectRedis } = await import("../src/config/redis.js");
    const { closeQueue, getQueue } = await import("../src/queue/queue.factory.js");

    let worker: ChildProcess | undefined;
    let server: Server | undefined;
    let userId: string | undefined;
    let jobId: string | undefined;
    let workerOut = "";

    try {
      const app = createApp();
      server = await listen(app);
      const address = server.address();

      if (!address || typeof address === "string") {
        throw new Error("Test server did not bind a port");
      }

      worker = spawn(process.execPath, ["--import", "tsx", "src/workers/worker.ts"], {
        cwd: process.cwd(),
        env: process.env,
        stdio: ["ignore", "pipe", "pipe"],
      });
      worker.stdout?.on("data", (chunk: Buffer) => {
        workerOut += chunk.toString();
      });
      worker.stderr?.on("data", (chunk: Buffer) => {
        workerOut += chunk.toString();
      });

      const readyAt = Date.now() + 15_000;

      while (!workerOut.includes("QueueFlow worker listening") && Date.now() < readyAt) {
        await delay(50);
      }

      if (!workerOut.includes("QueueFlow worker listening")) {
        throw new Error(`Worker did not start\n${workerOut}`);
      }

      if (await getQueue().isPaused()) {
        throw new Error("Queue is paused");
      }

      const base = `http://127.0.0.1:${address.port}`;
      const email = `integration-${randomUUID()}@example.com`;
      const password = "password123";
      const registered = await readJson(
        await fetch(`${base}/api/auth/register`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "Integration", email, password }),
        }),
      );

      if (registered.status !== 201) {
        throw new Error(`Register failed (${registered.status}): ${registered.raw}`);
      }

      const verifyToken = await readVerificationToken(email);
      const verified = await readJson(
        await fetch(`${base}/api/auth/verify-email`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token: verifyToken }),
        }),
      );

      if (verified.status !== 200) {
        throw new Error(`Verify failed (${verified.status}): ${verified.raw}`);
      }

      const loggedIn = await readJson(
        await fetch(`${base}/api/auth/login`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email, password }),
        }),
      );

      userId = loggedIn.data?.user?.id;
      const token = loggedIn.data?.token;

      if (loggedIn.status !== 200 || !token || !userId) {
        throw new Error(`Login failed (${loggedIn.status}): ${loggedIn.raw}`);
      }

      const submitted = await readJson(
        await fetch(`${base}/api/jobs`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            type: "SEND_EMAIL",
            payload: { to: "test@example.com", subject: "Hi", body: "Hello" },
          }),
        }),
      );

      jobId = submitted.data?.jobId;

      if (submitted.status !== 202 || !jobId) {
        throw new Error(`Submit failed (${submitted.status}): ${submitted.raw}`);
      }

      const deadline = Date.now() + 20_000;
      let status = "";

      while (Date.now() < deadline) {
        const row = await prisma.job.findUnique({
          where: { id: jobId },
          select: { status: true },
        });
        status = row?.status ?? "";

        if (status === "COMPLETED" || status === "FAILED") {
          break;
        }

        await delay(200);
      }

      expect(status, workerOut).toBe("COMPLETED");
    } finally {
      if (worker && !worker.killed) {
        worker.kill();
      }

      if (server) {
        const current = server;
        await new Promise<void>((resolve) => {
          current.close(() => resolve());
        });
      }

      if (jobId) {
        const bullJob = await getQueue().getJob(jobId).catch(() => undefined);
        await bullJob?.remove().catch(() => undefined);
      }

      if (userId) {
        await prisma.job.deleteMany({ where: { userId } });
        await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
      }

      if (worker?.pid) {
        await prisma.workerHeartbeat.deleteMany({ where: { pid: worker.pid } });
      }

      await closeQueue().catch(() => undefined);
      await disconnectRedis().catch(() => undefined);
      await prisma.$disconnect().catch(() => undefined);
    }
  }, 30_000);
});

function listen(app: import("express").Express): Promise<Server> {
  return new Promise((resolve, reject) => {
    const listening = app.listen(0, "127.0.0.1");
    listening.once("error", reject);
    listening.once("listening", () => resolve(listening));
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readVerificationToken(email: string): Promise<string> {
  const deadline = Date.now() + 10_000;

  while (Date.now() < deadline) {
    const response = await fetch("http://127.0.0.1:8025/api/v1/search?query=" + encodeURIComponent(`to:${email}`));

    if (response.ok) {
      const body = (await response.json()) as { messages?: Array<{ ID?: string }> };
      const id = body.messages?.[0]?.ID;

      if (id) {
        const detail = await fetch(`http://127.0.0.1:8025/api/v1/message/${id}`);
        const message = (await detail.json()) as { Text?: string; HTML?: string };
        const source = `${message.Text ?? ""}\n${message.HTML ?? ""}`;
        const match = source.match(/token=([a-f0-9]+)/);

        if (match?.[1]) {
          return match[1];
        }
      }
    }

    await delay(200);
  }

  throw new Error(`Mailpit did not receive a verification email for ${email}`);
}

async function readJson(response: Response): Promise<{
  status: number;
  raw: string;
  data?: { token?: string; jobId?: string; user?: { id?: string } };
}> {
  const raw = await response.text();
  let data: { token?: string; jobId?: string; user?: { id?: string } } | undefined;

  try {
    const parsed = JSON.parse(raw) as { data?: typeof data };
    data = parsed.data;
  } catch {
    data = undefined;
  }

  return { status: response.status, raw, ...(data ? { data } : {}) };
}
