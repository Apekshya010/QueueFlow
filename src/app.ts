import express from "express";
import { prisma } from "./config/database.js";
import { redis } from "./config/redis.js";
import { errorMiddleware, HttpError } from "./middleware/error.middleware.js";
import { requestLogger } from "./middleware/request-logger.js";
import { analyticsRouter } from "./modules/analytics/analytics.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { jobRouter } from "./modules/jobs/job.routes.js";
import { queueRouter } from "./modules/queues/queue.routes.js";
import { userRouter } from "./modules/users/user.routes.js";
import { workerRouter } from "./modules/workers/worker.routes.js";

const HEALTH_TIMEOUT_MS = 2000;

type DependencyStatus = "up" | "down";

export function createApp(): express.Express {
  const app = express();

  app.use(requestLogger);
  app.use(express.json());

  app.get("/health", async (_req, res) => {
    const [database, redisStatus] = await Promise.all([
      pingDatabase(),
      pingRedis(),
    ]);
    const healthy = database === "up" && redisStatus === "up";

    res.status(healthy ? 200 : 503).json({
      success: healthy,
      data: {
        status: healthy ? "ok" : "error",
        database,
        redis: redisStatus,
      },
    });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/analytics", analyticsRouter);
  app.use("/api/jobs", jobRouter);
  app.use("/api/queues", queueRouter);
  app.use("/api/users", userRouter);
  app.use("/api/workers", workerRouter);

  app.use((_req, _res, next) => {
    next(new HttpError(404, "Not found"));
  });

  app.use(errorMiddleware);

  return app;
}

async function pingDatabase(): Promise<DependencyStatus> {
  try {
    await withTimeout(prisma.$queryRawUnsafe("SELECT 1"), HEALTH_TIMEOUT_MS);
    return "up";
  } catch {
    return "down";
  }
}

async function pingRedis(): Promise<DependencyStatus> {
  if (redis.status !== "ready") {
    return "down";
  }

  try {
    const reply = await withTimeout(redis.ping(), HEALTH_TIMEOUT_MS);
    return reply === "PONG" ? "up" : "down";
  } catch {
    return "down";
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("Health check timed out"));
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
