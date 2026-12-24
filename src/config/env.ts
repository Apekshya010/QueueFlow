import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { z } from "zod";

if (existsSync(".env")) {
  loadEnvFile(".env");
}

const envSchema = z.object({
  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(5),
  // Must stay above the slowest processor. Email holdMs is at most 5s.
  WORKER_LOCK_DURATION_MS: z.coerce.number().int().min(1000).max(600_000).default(30_000),
  WORKER_STALLED_INTERVAL_MS: z.coerce.number().int().min(100).max(600_000).default(15_000),
  JWT_SECRET: z.string().min(16),
  APP_URL: z.url().default("http://localhost:5173"),
  MAIL_FROM: z.string().trim().min(1).default("QueueFlow <noreply@queueflow.local>"),
  MAIL_HOST: z.string().trim().min(1).default("127.0.0.1"),
  MAIL_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  MAIL_TRANSPORT: z.enum(["smtp", "resend"]).optional(),
  RESEND_API_KEY: z.string().trim().min(1).optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => {
      const name = issue.path.map(String).join(".") || "environment";
      return `${name}: ${issue.message}`;
    })
    .join("\n");

  console.error(`Invalid environment variables:\n${details}`);
  process.exit(1);
}

const mailTransport =
  parsed.data.MAIL_TRANSPORT ?? (parsed.data.NODE_ENV === "production" ? "resend" : "smtp");

if (parsed.data.NODE_ENV === "production" && mailTransport === "resend") {
  const missing: string[] = [];

  if (!parsed.data.RESEND_API_KEY) {
    missing.push("RESEND_API_KEY");
  }

  if (!process.env.MAIL_FROM?.trim()) {
    missing.push("MAIL_FROM");
  }

  if (missing.length > 0) {
    console.error(`Invalid environment variables:\n${missing.map((name) => `${name}: required in production`).join("\n")}`);
    process.exit(1);
  }
}

export const env = {
  ...parsed.data,
  MAIL_TRANSPORT: mailTransport,
};
