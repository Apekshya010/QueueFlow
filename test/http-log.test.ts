import type { Server } from "node:http";
import express from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import { requestLogger } from "../src/middleware/request-logger.js";
import { logger } from "../src/utils/logger.js";

describe("HTTP logs", () => {
  let server: Server | undefined;
  const info = vi.spyOn(logger, "info").mockImplementation(() => {});

  afterEach(async () => {
    info.mockClear();

    if (!server) {
      return;
    }

    const current = server;
    server = undefined;
    await new Promise<void>((resolve) => {
      current.close(() => resolve());
    });
  });

  it("records method, path, status, and duration without the body", async () => {
    const app = express();
    app.use(requestLogger);
    app.use(express.json());
    app.post("/api/auth/login", (_req, res) => {
      res.status(200).json({ success: true });
    });

    server = await listen(app);

    const address = server.address();

    if (!address || typeof address === "string") {
      throw new Error("Test server did not bind a port");
    }

    const response = await fetch(`http://127.0.0.1:${address.port}/api/auth/login?next=1`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "ada@example.com", password: "super-secret-password" }),
    });

    expect(response.status).toBe(200);

    const call = info.mock.calls.find((item) => {
      const fields = item[0];
      return typeof fields === "object" && fields !== null && "path" in fields;
    });

    expect(call?.[0]).toMatchObject({
      method: "POST",
      path: "/api/auth/login",
      status: 200,
    });
    expect((call?.[0] as { duration: number }).duration).toBeGreaterThanOrEqual(0);
    expect(JSON.stringify(call)).not.toContain("super-secret-password");
  });
});

function listen(app: express.Express): Promise<Server> {
  return new Promise((resolve, reject) => {
    const listening = app.listen(0, "127.0.0.1");
    listening.once("error", reject);
    listening.once("listening", () => resolve(listening));
  });
}
