import type { Prisma } from "../generated/prisma/client.js";
import { findJobOwner, summarizeJobs } from "../modules/jobs/job.repository.js";
import { logger } from "../utils/logger.js";

const UNASSIGNED_OWNER = "00000000-0000-0000-0000-000000000000";

export async function generateReportProcessor(
  payload: unknown,
  jobId: string,
): Promise<Prisma.InputJsonObject> {
  const range = readRange(payload);
  const userId = await reportOwnerId(jobId);
  const report = await summarizeJobs({
    excludeJobId: jobId,
    ...(range.from ? { from: range.from } : {}),
    ...(range.to ? { to: range.to } : {}),
    ...(userId ? { userId } : {}),
  });

  const counted =
    report.byStatus.WAITING +
    report.byStatus.DELAYED +
    report.byStatus.ACTIVE +
    report.byStatus.COMPLETED +
    report.byStatus.FAILED;

  logger.info(
    { jobId, type: "GENERATE_REPORT", counted },
    `GENERATE_REPORT job ${jobId} counted ${counted} jobs`,
  );

  return {
    byStatus: {
      waiting: report.byStatus.WAITING,
      delayed: report.byStatus.DELAYED,
      active: report.byStatus.ACTIVE,
      completed: report.byStatus.COMPLETED,
      failed: report.byStatus.FAILED,
    },
    byType: Object.fromEntries(report.byType.map((group) => [group.type, group.count])),
    recentFailures: report.recentFailures.map((failure) => ({
      id: failure.id,
      type: failure.type,
      error: failure.error,
      completedAt: failure.completedAt ? failure.completedAt.toISOString() : null,
    })),
  };
}

async function reportOwnerId(jobId: string): Promise<string | undefined> {
  const owner = await findJobOwner(jobId);

  if (owner?.user?.role === "ADMIN") {
    return undefined;
  }

  return owner?.userId ?? UNASSIGNED_OWNER;
}

function readRange(payload: unknown): { from?: Date; to?: Date } {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return {};
  }

  const record = payload as Record<string, unknown>;
  const from = readInstant(record, "from");
  const to = readInstant(record, "to");

  if (from && to && from.getTime() > to.getTime()) {
    throw new Error("from must be at or before to");
  }

  return {
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
}

function readInstant(payload: Record<string, unknown>, field: "from" | "to"): Date | undefined {
  const value = payload[field];

  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`Invalid date: ${field}`);
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid date: ${field}`);
  }

  return date;
}
