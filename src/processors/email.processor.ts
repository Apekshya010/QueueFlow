import { prisma } from "../config/database.js";
import { Prisma } from "../generated/prisma/client.js";
import { logger } from "../utils/logger.js";

const failedOnce = new Set<string>();
const SENT_RESULT = { message: "Email sent successfully" } satisfies Prisma.InputJsonObject;

export async function sendEmailProcessor(
  payload: unknown,
  jobId: string,
): Promise<Prisma.InputJsonObject> {
  const email = readEmail(payload);
  const holdMs = readHoldMs(payload);
  const alreadySent = await prisma.emailLog.findUnique({
    where: { jobId },
    select: { result: true },
  });

  if (alreadySent) {
    return resultOf(alreadySent.result);
  }

  if (holdMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, holdMs));
  }

  if (readFailOnce(payload) && !failedOnce.has(jobId)) {
    failedOnce.add(jobId);
    throw new Error("Simulated first-attempt failure");
  }

  try {
    await prisma.emailLog.create({
      data: {
        jobId,
        to: email.to,
        subject: email.subject,
        body: email.body,
        result: SENT_RESULT,
      },
    });
  } catch (error) {
    if (!isUniqueConflict(error)) {
      throw error;
    }

    const existing = await prisma.emailLog.findUnique({
      where: { jobId },
      select: { result: true },
    });

    return resultOf(existing?.result);
  }

  logger.info({ jobId, type: "SEND_EMAIL" }, `Sending email for job ${jobId}`);

  return SENT_RESULT;
}

function resultOf(value: Prisma.JsonValue | undefined): Prisma.InputJsonObject {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return SENT_RESULT;
  }

  return value;
}

function isUniqueConflict(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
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
