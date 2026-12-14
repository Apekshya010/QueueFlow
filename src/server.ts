import { createApp } from "./app.js";
import { disconnectDatabase } from "./config/database.js";
import { env } from "./config/env.js";
import { disconnectRedis } from "./config/redis.js";
import { closeQueue } from "./queue/queue.factory.js";

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`QueueFlow API listening on port ${env.PORT}`);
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
  console.log("QueueFlow API shutting down; waiting for in-flight requests");

  try {
    await stopAccepting();
    await closeQueue();
  } finally {
    await disconnectDatabase();
    await disconnectRedis();
  }

  console.log("QueueFlow API stopped");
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
