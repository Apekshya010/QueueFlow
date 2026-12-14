import { Queue, type Job } from "bullmq";
import { isRedisConnectionError, redis } from "../config/redis.js";
import { logger } from "../utils/logger.js";
import { defaultJobOptions, QUEUE_NAME, type QueueJobData } from "./queue.constants.js";

const REDIS_PING_TIMEOUT_MS = 1000;
const ENQUEUE_TIMEOUT_MS = 2000;

let queue: Queue | undefined;

export function getQueue(): Queue {
  if (!queue) {
    queue = new Queue(QUEUE_NAME, {
      connection: redis,
      defaultJobOptions,
    });

    queue.on("error", (error: Error) => {
      if (isRedisConnectionError(error)) {
        return;
      }

      logger.error(`Queue ${QUEUE_NAME} error: ${error.message}`);
    });
  }

  return queue;
}

export async function addJob(
  type: string,
  data: QueueJobData,
  options: {
    jobId: string;
    attempts: number;
    priority?: number;
    delay?: number;
  },
): Promise<Job<QueueJobData>> {
  await assertRedisReady();

  return withTimeout(
    getQueue().add(type, data, {
      jobId: options.jobId,
      attempts: options.attempts,
      ...(options.priority ? { priority: options.priority } : {}),
      ...(options.delay ? { delay: options.delay } : {}),
    }),
    ENQUEUE_TIMEOUT_MS,
    "Timed out while enqueueing job",
  );
}

async function assertRedisReady(): Promise<void> {
  const reply = await withTimeout(
    redis.ping(),
    REDIS_PING_TIMEOUT_MS,
    "Redis is unavailable",
  );

  if (reply !== "PONG") {
    throw new Error("Redis is unavailable");
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(message));
    }, timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export async function closeQueue(): Promise<void> {
  if (!queue) {
    return;
  }

  const current = queue;
  queue = undefined;
  await current.close();
}
