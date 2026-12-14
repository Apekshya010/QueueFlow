import { createApp } from "./app.js";
import { disconnectDatabase } from "./config/database.js";
import { env } from "./config/env.js";
import { disconnectRedis } from "./config/redis.js";
import { closeQueue } from "./queue/queue.factory.js";
import { logger } from "./utils/logger.js";

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info(`QueueFlow API listening on port ${env.PORT}`);
});

let shuttingDown = false;

server.on("request", (_req, res) => {
  let settled = false;

  const finish = (): void => {
    if (settled) {
      return;
    }

    settled = true;

    if (shuttingDown) {
      server.closeIdleConnections();
    }
  };

  res.on("finish", finish);
  res.on("close", finish);
});

async function shutdown(): Promise<void> {
  logger.info("QueueFlow API shutting down; waiting for in-flight requests");

  try {
    await stopAccepting();
    await closeQueue();
  } finally {
    await disconnectDatabase();
    await disconnectRedis();
  }

  logger.info("QueueFlow API stopped");
}

function stopAccepting(): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });

    server.closeIdleConnections();
  });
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
      logger.error(error instanceof Error ? error.message : "QueueFlow API shutdown failed");
      process.exit(1);
    });
}

process.on("SIGINT", () => {
  handleSignal("SIGINT");
});

process.on("SIGTERM", () => {
  handleSignal("SIGTERM");
});
