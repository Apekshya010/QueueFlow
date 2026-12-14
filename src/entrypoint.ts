import { spawn } from "node:child_process";

const role = process.argv[2] === "worker" ? "worker" : "api";

try {
  if (role === "api") {
    await run(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"]);
    await run(process.execPath, ["dist/seed.js"]);
  }

  await import(role === "worker" ? "./workers/worker.js" : "./server.js");
} catch (error: unknown) {
  const message = error instanceof Error ? error.message : "QueueFlow failed to start";
  console.error(message);
  process.exit(1);
}

function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit" });

    child.on("error", reject);
    child.on("exit", (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`${command} ${args.join(" ")} failed (${signal ?? String(code)})`));
    });
  });
}
