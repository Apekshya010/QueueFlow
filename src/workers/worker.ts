import { env } from "../config/env.js";
import { UnrecoverableError, Worker, type Job } from "bullmq";
import { disconnectDatabase } from "../config/database.js";
import { disconnectRedis, isRedisConnectionError, redis } from "../config/redis.js";
import {
  findCompletedJobResult,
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
import { logJob, logger } from "../utils/logger.js";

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

  const completedResult = await findCompletedJobResult(id);

  if (completedResult) {
    logJob({
      jobId: id,
      type: jobTypeOf(job),
      attempt: attemptNumberOf(job),
      outcome: "already_completed",
    });
    return storedResult(completedResult);
  }

  try {
    await markJobActive(id, attemptNumberOf(job));
  } catch (error) {
    if (isMissingJob(error)) {
      logger.error({ jobId: id, type: jobTypeOf(job) }, `Job ${id} was not found in PostgreSQL`);
      throw new UnrecoverableError(`Job ${id} was not found in PostgreSQL`);
    }

    throw error;
  }

  logJob({
    jobId: id,
    type: jobTypeOf(job),
    attempt: attemptNumberOf(job),
    outcome: "active",
  });

  const processor = processors[job.data.type];

  if (!processor) {
    throw new Error("Unsupported job type");
  }

  return storedResult(await processor(job.data.payload, id));
}

worker.on("completed", (job, result) => {
  const id = databaseIdOf(job);

  if (!id) {
    logger.error("Completed job is missing an id");
    return;
  }

  const type = jobTypeOf(job);
  const attempt = attemptNumberOf(job);

  trackStatusWrite(
    markJobCompleted(id, result, attempt)
      .then(() => {
        logJob({ jobId: id, type, attempt, outcome: "completed" });
      })
      .catch((error: unknown) => {
        reportUpdateError(id, error);
      }),
  );
});

worker.on("failed", (job, error) => {
  if (!job) {
    logger.error("Failed job is missing");
    return;
  }

  const id = databaseIdOf(job);

  if (!id) {
    logger.error("Failed job is missing an id");
    return;
  }

  const maxAttempts = job.opts.attempts ?? 1;
  const terminal = error.name === "UnrecoverableError" || job.attemptsMade >= maxAttempts;
  const type = jobTypeOf(job);
  const attempt = attemptNumberOf(job);

  trackStatusWrite(
    markJobAttemptEnded(id, storedError(error), attempt, terminal)
      .then(() => {
        logJob({
          jobId: id,
          type,
          attempt,
          outcome: terminal ? "failed" : "waiting",
        });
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
      .then((released) => {
        if (released) {
          logJob(
            {
              jobId: released.id,
              type: released.type,
              attempt: released.attempt,
              outcome: "stalled",
            },
            { detail: "returning it to waiting" },
          );
        }
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "unknown error";
        logger.error({ jobId }, `Stalled job ${jobId} could not be released: ${message}`);
      }),
  );
});

worker.on("error", (error: Error) => {
  if (isRedisConnectionError(error)) {
    return;
  }

  logger.error(`Worker error: ${error.message}`);
});

worker.on("ready", () => {
  logger.info(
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
      logger.error(`Worker heartbeat failed: ${message}`);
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

function jobTypeOf(job: Job<QueueJobData>): string {
  if (typeof job.data.type === "string" && job.data.type.length > 0) {
    return job.data.type;
  }

  return "unknown";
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
    logger.error({ jobId: id }, `Job ${id} was not found in PostgreSQL`);
    return;
  }

  const message = error instanceof Error ? error.message : "unknown error";
  logger.error({ jobId: id }, `Job ${id} status update failed: ${message}`);
}

const pendingStatusWrites = new Set<Promise<void>>();

function trackStatusWrite(write: Promise<void>): void {
  pendingStatusWrites.add(write);
  void write.finally(() => {
    pendingStatusWrites.delete(write);
  });
}

async function shutdown(): Promise<void> {
  logger.info("QueueFlow worker shutting down; waiting for the active job to finish");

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

  logger.info("QueueFlow worker stopped");
}

function handleSignal(signal: NodeJS.Signals): void {
  if (shuttingDown) {
    logger.error(`Received ${signal} again, forcing exit`);
    process.exit(1);
  }

  shuttingDown = true;
  logger.info(`Received ${signal}, shutting down`);

  shutdown()
    .then(() => {
      process.exit(0);
    })
    .catch((error: unknown) => {
      logger.error(error instanceof Error ? error.message : "QueueFlow worker shutdown failed");
      process.exit(1);
    });
}

process.on("SIGINT", () => {
  handleSignal("SIGINT");
});

process.on("SIGTERM", () => {
  handleSignal("SIGTERM");
});
