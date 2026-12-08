import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { JobStatus, Role } from "../../generated/prisma/client.js";
import { JOB_TYPES, MAX_DELAY_MS, MAX_PRIORITY } from "../../queue/queue.constants.js";
import { addJob } from "../../queue/queue.factory.js";
import {
  claimFailedJob,
  countJobs,
  createJob,
  findJobAttempts,
  findJobById,
  findJobForRetry,
  findJobId,
  findJobs,
  markJobFailed,
  setBullJobId,
} from "./job.repository.js";

export class EnqueueFailedError extends Error {
  readonly statusCode = 503;

  constructor(message: string) {
    super(message);
    this.name = "EnqueueFailedError";
  }
}

const submitJobSchema = z.object({
  type: z.enum(JOB_TYPES),
  payload: z.record(z.string(), z.json()),
  options: z
    .object({
      attempts: z.number().int().min(1).max(5).default(3),
      priority: z.number().int().min(1).max(MAX_PRIORITY).optional(),
      delay: z.number().int().min(0).max(MAX_DELAY_MS).optional(),
    })
    .default({ attempts: 3 }),
});

export type SubmitJobInput = z.infer<typeof submitJobSchema>;

const publicStatusSchema = z.enum(["waiting", "delayed", "active", "completed", "failed"]);

const listJobsQuerySchema = z.object({
  status: z.string().trim().toLowerCase().pipe(publicStatusSchema).optional(),
  type: z.string().trim().min(1).max(64).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  id: z.string().trim().min(1).max(36).optional(),
});

const jobIdSchema = z.uuid();

const publicToDbStatus = {
  waiting: "WAITING",
  delayed: "DELAYED",
  active: "ACTIVE",
  completed: "COMPLETED",
  failed: "FAILED",
} as const satisfies Record<z.infer<typeof publicStatusSchema>, JobStatus>;

export type ListJobsQuery = z.infer<typeof listJobsQuerySchema>;

export type JobActor = {
  id: string;
  role: Role;
};

export type RetryJobResult =
  | { outcome: "missing" }
  | { outcome: "conflict" }
  | { outcome: "queued"; id: string; status: JobStatus };

export function parseSubmitJob(body: unknown): SubmitJobInput {
  return submitJobSchema.parse(body);
}

export function parseListJobsQuery(query: unknown): ListJobsQuery {
  return listJobsQuerySchema.parse(query);
}

export function parseJobId(id: unknown): string {
  return jobIdSchema.parse(id);
}

export async function submitJob(input: SubmitJobInput, actor: JobActor) {
  const delayMs = input.options.delay ?? 0;
  const priority = input.options.priority ?? 0;
  const job = await createJob({
    type: input.type,
    payload: input.payload,
    maxAttempts: input.options.attempts,
    priority,
    delayMs,
    scheduledFor: delayMs > 0 ? new Date(Date.now() + delayMs) : null,
    status: delayMs > 0 ? "DELAYED" : "WAITING",
    userId: actor.id,
  });

  try {
    await addJob(
      job.type,
      {
        type: job.type,
        payload: input.payload,
        jobId: job.id,
        attemptOffset: 0,
      },
      {
        jobId: job.id,
        attempts: job.maxAttempts,
        ...(priority > 0 ? { priority } : {}),
        ...(delayMs > 0 ? { delay: delayMs } : {}),
      },
    );
  } catch (error) {
    const message = errorText(error);
    await markJobFailed(job.id, message);
    throw new EnqueueFailedError(message);
  }

  return setBullJobId(job.id, job.id);
}

export async function retryFailedJob(id: string, actor: JobActor): Promise<RetryJobResult> {
  const userId = ownerId(actor);
  const job = await findScopedJob(id, userId, findJobForRetry);

  if (!job) {
    return { outcome: "missing" };
  }

  if (job.status !== "FAILED") {
    return { outcome: "conflict" };
  }

  const claimed = userId ? await claimFailedJob(id, userId) : await claimFailedJob(id);

  if (!claimed) {
    const current = await findScopedJob(id, userId, findJobForRetry);
    return current ? { outcome: "conflict" } : { outcome: "missing" };
  }

  const bullJobId = randomUUID();

  try {
    await addJob(
      job.type,
      {
        type: job.type,
        payload: job.payload,
        jobId: job.id,
        attemptOffset: job.attemptsMade,
      },
      {
        jobId: bullJobId,
        attempts: job.maxAttempts,
        ...(job.priority > 0 ? { priority: job.priority } : {}),
      },
    );
  } catch (error) {
    const message = errorText(error);
    await markJobFailed(job.id, message);
    throw new EnqueueFailedError(message);
  }

  const queued = await setBullJobId(job.id, bullJobId);

  return { outcome: "queued", id: queued.id, status: queued.status };
}

export async function listJobs(query: ListJobsQuery, actor: JobActor) {
  const userId = ownerId(actor);
  const { items, total } = await findJobs({
    ...(query.status ? { status: publicToDbStatus[query.status] } : {}),
    ...(query.type ? { type: query.type } : {}),
    ...(query.id ? { idContains: query.id } : {}),
    ...(userId ? { userId } : {}),
    skip: (query.page - 1) * query.pageSize,
    take: query.pageSize,
  });

  return {
    items: items.map((job) => toListItem(job, actor.role === "ADMIN")),
    page: query.page,
    pageSize: query.pageSize,
    total,
  };
}

export async function jobOverview(actor: JobActor) {
  return countJobs(ownerId(actor));
}

export async function getJob(id: string, actor: JobActor) {
  const job = await findScopedJob(id, ownerId(actor), findJobById);

  if (!job) {
    return null;
  }

  return toJobDetail(job, actor.role === "ADMIN");
}

export async function listJobAttempts(id: string, actor: JobActor) {
  const job = await findScopedJob(id, ownerId(actor), findJobId);

  if (!job) {
    return null;
  }

  const attempts = await findJobAttempts(id);

  return attempts.map((attempt) => ({
    id: attempt.id,
    attemptNumber: attempt.attemptNumber,
    status: attempt.status.toLowerCase(),
    error: attempt.error,
    startedAt: attempt.startedAt,
    completedAt: attempt.completedAt,
  }));
}

function toListItem(
  job: {
    id: string;
    type: string;
    status: JobStatus;
    attemptsMade: number;
    maxAttempts: number;
    createdAt: Date;
    startedAt: Date | null;
    completedAt: Date | null;
    user: { id: string; name: string; email: string } | null;
  },
  includeOwner: boolean,
) {
  return {
    id: job.id,
    type: job.type,
    status: job.status.toLowerCase(),
    attemptsMade: job.attemptsMade,
    maxAttempts: job.maxAttempts,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    ...(includeOwner
      ? {
          createdBy: job.user
            ? { id: job.user.id, name: job.user.name, email: job.user.email }
            : null,
        }
      : {}),
  };
}

function toJobDetail(job: {
  id: string;
  type: string;
  status: JobStatus;
  attemptsMade: number;
  maxAttempts: number;
  createdAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
  payload: unknown;
  result: unknown;
  error: string | null;
  priority: number;
  delayMs: number;
  scheduledFor: Date | null;
  user: { id: string; name: string; email: string } | null;
}, includeOwner: boolean) {
  return {
    ...toListItem(job, includeOwner),
    payload: job.payload,
    result: job.result,
    error: job.error,
    priority: job.priority,
    delayMs: job.delayMs,
    scheduledFor: job.scheduledFor,
  };
}

function ownerId(actor: JobActor): string | undefined {
  return actor.role === "ADMIN" ? undefined : actor.id;
}

function findScopedJob<T>(
  id: string,
  userId: string | undefined,
  find: (id: string, userId?: string) => Promise<T>,
): Promise<T> {
  if (userId) {
    return find(id, userId);
  }

  return find(id);
}

function errorText(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }

  return "Failed to enqueue job";
}
