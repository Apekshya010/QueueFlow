import { Redis } from "ioredis";
import { logger } from "../utils/logger.js";
import { env } from "./env.js";

const RETRY_DELAY_STEP_MS = 200;
const RETRY_DELAY_CAP_MS = 2000;
const RETRY_LOG_EVERY_MS = 5000;

const CONNECTION_ERROR =
  /ECONNREFUSED|ECONNRESET|EAI_AGAIN|ENOTFOUND|ETIMEDOUT|EPIPE|Connection is closed|connect ECONN|Stream isn't writeable|Socket closed/i;

let closing = false;
let redisDown = false;
let outageLoggedAt = 0;

export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
  retryStrategy(times: number): number {
    return Math.min(times * RETRY_DELAY_STEP_MS, RETRY_DELAY_CAP_MS);
  },
});

redis.on("error", () => {
  logRedisOutage();
});

redis.on("close", () => {
  logRedisOutage();
});

redis.on("ready", () => {
  if (!redisDown) {
    return;
  }

  redisDown = false;
  logger.info("Redis connection restored");
});

export function isRedisConnectionError(error: Error): boolean {
  if (error.message.trim().length === 0) {
    return true;
  }

  const code = "code" in error && typeof error.code === "string" ? error.code : "";

  return CONNECTION_ERROR.test(error.message) || CONNECTION_ERROR.test(code);
}

export async function disconnectRedis(): Promise<void> {
  closing = true;

  if (redis.status === "end" || redis.status === "close") {
    return;
  }

  try {
    await redis.quit();
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    if (!CONNECTION_ERROR.test(message)) {
      throw error;
    }
  }
}

function logRedisOutage(): void {
  if (closing) {
    return;
  }

  const now = Date.now();

  if (redisDown && now - outageLoggedAt < RETRY_LOG_EVERY_MS) {
    return;
  }

  redisDown = true;
  outageLoggedAt = now;
  logger.error("Redis unavailable; retrying");
}
