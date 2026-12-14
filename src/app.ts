import { existsSync } from "node:fs";
import path from "node:path";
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

  app.get("/health", (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        status: "ok",
      },
    });
  });

  app.get("/ready", async (_req, res) => {
    const [database, redisStatus] = await Promise.all([
      pingDatabase(),
      pingRedis(),
    ]);
    const ready = database === "up" && redisStatus === "up";

    res.status(ready ? 200 : 503).json({
      success: ready,
      data: {
        status: ready ? "ok" : "error",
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

  servePortal(app);

  app.use((_req, _res, next) => {
    next(new HttpError(404, "Not found"));
  });

  app.use(errorMiddleware);

  return app;
}

function servePortal(app: express.Express): void {
  const portalDist = path.resolve(process.cwd(), "portal", "dist");

  if (!existsSync(portalDist)) {
    return;
  }

  const indexFile = path.join(portalDist, "index.html");
  app.use(express.static(portalDist));
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      next();
      return;
    }

    if (
      req.path === "/health" ||
      req.path === "/ready" ||
      req.path === "/api" ||
      req.path.startsWith("/api/") ||
      path.extname(req.path).length > 0
    ) {
      next();
      return;
    }

    res.sendFile(indexFile, (error) => {
      if (error) {
        next(error);
      }
    });
  });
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
