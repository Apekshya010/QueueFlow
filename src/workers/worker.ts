import { env } from "../config/env.js";
import { UnrecoverableError, Worker, type Job } from "bullmq";
import { disconnectDatabase } from "../config/database.js";
import { disconnectRedis, isRedisConnectionError, redis } from "../config/redis.js";
import {
  isMissingJob,
  markJobActive,
  markJobAttemptEnded,
  markJobCompleted,
  releaseStalledJob,
} from "../modules/jobs/job.repository.js";
import type { Prisma } from "../generated/prisma/client.js";
import { processors } from "../processors/index.js";
import { QUEUE_NAME, type QueueJobData } from "../queue/queue.constants.js";
import { saveHeartbeat } from "../modules/workers/worker.repository.js";

const STORED_ERROR_LIMIT = 4000;
const HEARTBEAT_MS = 10_000;
const WORKER_NAME = "queueflow-worker";
let shuttingDown = false;

const worker = new Worker<QueueJobData, Prisma.InputJsonObject>(
  QUEUE_NAME,
  processJob,
  {
    connection: redis,
    concurrency: env.WORKER_CONCURRENCY,
    lockDuration: env.WORKER_LOCK_DURATION_MS,
    stalledInterval: env.WORKER_STALLED_INTERVAL_MS,
    maxStalledCount: 1,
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

  trackStatusWrite(
    markJobCompleted(id, result, attemptNumberOf(job))
      .then(() => {
        console.log(`Job ${id} completed`);
      })
      .catch((error: unknown) => {
        reportUpdateError(id, error);
      }),
  );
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
  const terminal = error.name === "UnrecoverableError" || job.attemptsMade >= maxAttempts;

  trackStatusWrite(
    markJobAttemptEnded(id, storedError(error), attemptNumberOf(job), terminal)
      .then(() => {
        console.log(`Job ${id} ${terminal ? "failed" : "waiting"}`);
      })
      .catch((updateError: unknown) => {
        reportUpdateError(id, updateError);
      }),
  );
});

worker.on("stalled", (jobId) => {
  const staleBefore = new Date(Date.now() - env.WORKER_LOCK_DURATION_MS + 1000);

  trackStatusWrite(
    releaseStalledJob(jobId, staleBefore)
      .then((id) => {
        if (id) {
          console.log(`Job ${id} stalled; returning it to waiting`);
        }
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "unknown error";
        console.error(`Stalled job ${jobId} could not be released: ${message}`);
      }),
  );
});

worker.on("error", (error: Error) => {
  if (isRedisConnectionError(error)) {
    return;
  }

  console.error(`Worker error: ${error.message}`);
});

worker.on("ready", () => {
  console.log(
    `QueueFlow worker listening on queue ${QUEUE_NAME} with concurrency ${env.WORKER_CONCURRENCY}, lock ${env.WORKER_LOCK_DURATION_MS}ms, stall check every ${env.WORKER_STALLED_INTERVAL_MS}ms`,
  );
});

let heartbeatId: string | null = null;
let heartbeatTimer: ReturnType<typeof setInterval> | undefined;
let heartbeatWrite: Promise<void> | undefined;

function beat(): void {
  heartbeatWrite = saveHeartbeat({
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

const pendingStatusWrites = new Set<Promise<void>>();

function trackStatusWrite(write: Promise<void>): void {
  pendingStatusWrites.add(write);
  void write.finally(() => {
    pendingStatusWrites.delete(write);
  });
}

async function shutdown(): Promise<void> {
  console.log("QueueFlow worker shutting down; waiting for the active job to finish");

  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = undefined;
  }

  const heartbeat = heartbeatWrite;

  try {
    await worker.close();
    await Promise.allSettled([...pendingStatusWrites]);

    if (heartbeat) {
      await heartbeat;
    }
  } finally {
    await disconnectDatabase();
    await disconnectRedis();
  }

  console.log("QueueFlow worker stopped");
}

function handleSignal(signal: NodeJS.Signals): void {
  if (shuttingDown) {
    console.error(`Received ${signal} again, forcing exit`);
    process.exit(1);
  }

  shuttingDown = true;
  console.log(`Received ${signal}, shutting down`);

  shutdown()
    .then(() => {
      process.exit(0);
    })
    .catch((error: unknown) => {
      console.error(error);
      process.exit(1);
    });
}

process.on("SIGINT", () => {
  handleSignal("SIGINT");
});

process.on("SIGTERM", () => {
  handleSignal("SIGTERM");
});
