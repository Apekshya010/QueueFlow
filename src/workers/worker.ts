import { env } from "../config/env.js";
import { UnrecoverableError, Worker, type Job } from "bullmq";
import { disconnectDatabase } from "../config/database.js";
import { disconnectRedis, redis } from "../config/redis.js";
import {
  isMissingJob,
  markJobActive,
  markJobAttemptEnded,
  markJobCompleted,
} from "../modules/jobs/job.repository.js";
import type { Prisma } from "../generated/prisma/client.js";
import { processors } from "../processors/index.js";
import { QUEUE_NAME, type QueueJobData } from "../queue/queue.constants.js";
import { saveHeartbeat } from "../modules/workers/worker.repository.js";

const STORED_ERROR_LIMIT = 4000;
const HEARTBEAT_MS = 10_000;
const WORKER_NAME = "queueflow-worker";

const worker = new Worker<QueueJobData, Prisma.InputJsonObject>(
  QUEUE_NAME,
  processJob,
  {
    connection: redis,
    concurrency: env.WORKER_CONCURRENCY,
  },
);

async function processJob(job: Job<QueueJobData>): Promise<Prisma.InputJsonObject> {
  const id = databaseIdOf(job);

  if (!id) {
    throw new UnrecoverableError("Job is missing an id");
  }

  try {
    await markJobActive(id, attemptNumberOf(job));
  } catch (error) {
    if (isMissingJob(error)) {
      console.error(`Job ${id} was not found in PostgreSQL`);
      throw new UnrecoverableError(`Job ${id} was not found in PostgreSQL`);
    }

    throw error;
  }

  console.log(`Job ${id} active`);

  const processor = processors[job.data.type];

  if (!processor) {
    throw new Error("Unsupported job type");
  }

  return storedResult(await processor(job.data.payload, id));
}

worker.on("completed", (job, result) => {
  const id = databaseIdOf(job);

  if (!id) {
    console.error("Completed job is missing an id");
    return;
  }

  markJobCompleted(id, result, attemptNumberOf(job))
    .then(() => {
      console.log(`Job ${id} completed`);
    })
    .catch((error: unknown) => {
      reportUpdateError(id, error);
    });
});

worker.on("failed", (job, error) => {
  if (!job) {
    console.error("Failed job is missing");
    return;
  }

  const id = databaseIdOf(job);

  if (!id) {
    console.error("Failed job is missing an id");
    return;
  }

  const maxAttempts = job.opts.attempts ?? 1;
  const terminal = job.attemptsMade >= maxAttempts;

  markJobAttemptEnded(id, storedError(error), attemptNumberOf(job), terminal)
    .then(() => {
      console.log(`Job ${id} ${terminal ? "failed" : "waiting"}`);
    })
    .catch((updateError: unknown) => {
      reportUpdateError(id, updateError);
    });
});

worker.on("error", (error: Error) => {
  console.error(`Worker error: ${error.message}`);
});

worker.on("ready", () => {
  console.log(
    `QueueFlow worker listening on queue ${QUEUE_NAME} with concurrency ${env.WORKER_CONCURRENCY}`,
  );
});

let heartbeatId: string | null = null;
let heartbeatTimer: ReturnType<typeof setInterval> | undefined;

function beat(): void {
  saveHeartbeat({
    id: heartbeatId,
    name: WORKER_NAME,
    pid: process.pid,
    concurrency: env.WORKER_CONCURRENCY,
  })
    .then((id) => {
      heartbeatId = id;
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "unknown error";
      console.error(`Worker heartbeat failed: ${message}`);
    });
}

beat();
heartbeatTimer = setInterval(beat, HEARTBEAT_MS);

function storedResult(value: unknown): Prisma.InputJsonObject {
  let serialized: string;

  try {
    serialized = JSON.stringify(value);
  } catch {
    throw new Error("Processor result is not JSON-serializable");
  }

  if (serialized === undefined) {
    throw new Error("Processor result is not JSON-serializable");
  }

  const parsed: unknown = JSON.parse(serialized);

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("Processor result must be a JSON object");
  }

  return parsed as Prisma.InputJsonObject;
}

function storedError(error: unknown): string {
  const message = error instanceof Error && error.message.trim().length > 0 ? error.message.trim() : "Job failed";

  if (env.NODE_ENV !== "development" || !(error instanceof Error) || !error.stack) {
    return message.slice(0, STORED_ERROR_LIMIT);
  }

  return error.stack.slice(0, STORED_ERROR_LIMIT);
}

function databaseIdOf(job: Job<QueueJobData>): string | undefined {
  if (typeof job.data.jobId === "string" && job.data.jobId.length > 0) {
    return job.data.jobId;
  }

  return job.id;
}

function attemptNumberOf(job: Job<QueueJobData>): number {
  // attemptsStarted increments when the job becomes active. attemptsMade
  // catches up only after that attempt finishes, so it is still 0 on the first run.
  const started = job.attemptsStarted > 0 ? job.attemptsStarted : Math.max(job.attemptsMade, 1);
  const offset =
    typeof job.data.attemptOffset === "number" && job.data.attemptOffset > 0
      ? job.data.attemptOffset
      : 0;

  return offset + started;
}

function reportUpdateError(id: string, error: unknown): void {
  if (isMissingJob(error)) {
    console.error(`Job ${id} was not found in PostgreSQL`);
    return;
  }

  const message = error instanceof Error ? error.message : "unknown error";
  console.error(`Job ${id} status update failed: ${message}`);
}

let shuttingDown = false;

async function shutdown(): Promise<void> {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
  }

  await worker.close();
  await disconnectDatabase();
  await disconnectRedis();
}

process.once("SIGINT", () => {
  shutdown()
    .then(() => {
      process.exit(0);
    })
    .catch((error: unknown) => {
      console.error(error);
      process.exit(1);
    });
});

process.once("SIGTERM", () => {
  shutdown()
    .then(() => {
      process.exit(0);
    })
    .catch((error: unknown) => {
      console.error(error);
      process.exit(1);
    });
});
