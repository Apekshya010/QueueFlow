import type { Prisma } from "../generated/prisma/client.js";

const failedOnce = new Set<string>();

export async function sendEmailProcessor(
  payload: unknown,
  jobId: string,
): Promise<Prisma.InputJsonObject> {
  if (readFailOnce(payload) && !failedOnce.has(jobId)) {
    failedOnce.add(jobId);
    throw new Error("Simulated first-attempt failure");
  }

  const email = readEmail(payload);
  const holdMs = readHoldMs(payload);

  if (holdMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, holdMs));
  }

  console.log(
    `Sending email for job ${jobId} to ${email.to} with subject "${email.subject}"`,
  );

  return { message: "Email sent successfully" };
}

function readHoldMs(payload: unknown): number {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return 0;
  }

  const value = (payload as Record<string, unknown>).holdMs;

  if (value === undefined) {
    return 0;
  }

  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 5000) {
    throw new Error("holdMs must be an integer from 0 to 5000");
  }

  return value;
}

function readFailOnce(payload: unknown): boolean {
  return (
    typeof payload === "object" &&
    payload !== null &&
    !Array.isArray(payload) &&
    (payload as Record<string, unknown>).failOnce === true
  );
}

function readEmail(payload: unknown): { to: string; subject: string; body: string } {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw new Error("Missing required field: to");
  }

  const record = payload as Record<string, unknown>;

  return {
    to: requiredText(record, "to"),
    subject: requiredText(record, "subject"),
    body: requiredText(record, "body"),
  };
}

function requiredText(payload: Record<string, unknown>, field: "to" | "subject" | "body"): string {
  const value = payload[field];

  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`Missing required field: ${field}`);
  }

  return value;
}
