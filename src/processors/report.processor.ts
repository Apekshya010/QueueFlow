import type { Prisma } from "../generated/prisma/client.js";
import { summarizeJobs } from "../modules/jobs/job.repository.js";

export async function generateReportProcessor(
  payload: unknown,
  jobId: string,
): Promise<Prisma.InputJsonObject> {
  const range = readRange(payload);
  const report = await summarizeJobs({
    excludeJobId: jobId,
    ...(range.from ? { from: range.from } : {}),
    ...(range.to ? { to: range.to } : {}),
  });

  const counted =
    report.byStatus.WAITING +
    report.byStatus.DELAYED +
    report.byStatus.ACTIVE +
    report.byStatus.COMPLETED +
    report.byStatus.FAILED;

  console.log(`GENERATE_REPORT job ${jobId} counted ${counted} jobs`);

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
