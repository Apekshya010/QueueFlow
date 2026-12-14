import { prisma } from "../../config/database.js";
import { Prisma, type JobStatus } from "../../generated/prisma/client.js";

const jobListSelect = {
  id: true,
  type: true,
  status: true,
  attemptsMade: true,
  maxAttempts: true,
  createdAt: true,
  startedAt: true,
  completedAt: true,
  user: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
} satisfies Prisma.JobSelect;

const jobDetailSelect = {
  ...jobListSelect,
  payload: true,
  result: true,
  error: true,
  priority: true,
  delayMs: true,
  scheduledFor: true,
} satisfies Prisma.JobSelect;

export function createJob(input: {
  type: string;
  payload: Prisma.InputJsonObject;
  maxAttempts: number;
  priority: number;
  delayMs: number;
  scheduledFor: Date | null;
  status: "WAITING" | "DELAYED";
  userId: string;
}) {
  return prisma.job.create({
    data: {
      type: input.type,
      payload: input.payload,
      maxAttempts: input.maxAttempts,
      priority: input.priority,
      delayMs: input.delayMs,
      scheduledFor: input.scheduledFor,
      status: input.status,
      userId: input.userId,
    },
  });
}

export function markJobFailed(id: string, error: string) {
  return prisma.job.update({
    where: { id },
    data: {
      status: "FAILED",
      error,
    },
  });
}

export const INTERRUPTED_ATTEMPT_ERROR = "Worker stopped before the attempt finished";

export function markJobActive(id: string, attemptNumber: number) {
  const startedAt = new Date();

  return prisma.$transaction(async (tx) => {
    await tx.jobAttempt.updateMany({
      where: {
        jobId: id,
        status: "ACTIVE",
        attemptNumber: { not: attemptNumber },
      },
      data: {
        status: "FAILED",
        error: INTERRUPTED_ATTEMPT_ERROR,
        completedAt: startedAt,
      },
    });

    const job = await tx.job.update({
      where: { id },
      data: {
        status: "ACTIVE",
        startedAt,
        attemptsMade: attemptNumber,
      },
    });

    await tx.jobAttempt.create({
      data: {
        jobId: id,
        attemptNumber,
        status: "ACTIVE",
        startedAt,
      },
    });

    return job;
  });
}

export function markJobCompleted(
  id: string,
  result: Prisma.InputJsonValue,
  attemptNumber: number,
) {
  const completedAt = new Date();

  return prisma.$transaction(async (tx) => {
    const current = await tx.job.findUnique({
      where: { id },
      select: { status: true },
    });

    if (current?.status === "COMPLETED") {
      return tx.job.findUniqueOrThrow({ where: { id } });
    }

    const job = await tx.job.update({
      where: { id },
      data: {
        status: "COMPLETED",
        result,
        error: null,
        completedAt,
        attemptsMade: attemptNumber,
      },
    });

    await tx.jobAttempt.updateMany({
      where: {
        jobId: id,
        attemptNumber,
      },
      data: {
        status: "COMPLETED",
        error: null,
        completedAt,
      },
    });

    return job;
  });
}

export async function findCompletedJobResult(id: string): Promise<Prisma.InputJsonObject | null> {
  const job = await prisma.job.findUnique({
    where: { id },
    select: { status: true, result: true },
  });

  if (!job || job.status !== "COMPLETED") {
    return null;
  }

  if (typeof job.result !== "object" || job.result === null || Array.isArray(job.result)) {
    return { message: "Job already completed" };
  }

  return job.result;
}

export function markJobAttemptEnded(
  id: string,
  error: string,
  attemptNumber: number,
  terminal: boolean,
) {
  const completedAt = new Date();

  return prisma.$transaction(async (tx) => {
    const attempt = await tx.jobAttempt.findUnique({
      where: {
        jobId_attemptNumber: {
          jobId: id,
          attemptNumber,
        },
      },
      select: { id: true },
    });

    if (attempt) {
      await tx.jobAttempt.update({
        where: { id: attempt.id },
        data: {
          status: "FAILED",
          error,
          completedAt,
        },
      });
    } else if (terminal) {
      await tx.jobAttempt.updateMany({
        where: {
          jobId: id,
          status: "ACTIVE",
        },
        data: {
          status: "FAILED",
          error,
          completedAt,
        },
      });
    } else {
      await tx.jobAttempt.update({
        where: {
          jobId_attemptNumber: {
            jobId: id,
            attemptNumber,
          },
        },
        data: {
          status: "FAILED",
          error,
          completedAt,
        },
      });
    }

    return tx.job.update({
      where: { id },
      data: {
        status: terminal ? "FAILED" : "WAITING",
        error,
        attemptsMade: attemptNumber,
        ...(terminal ? { completedAt } : {}),
      },
    });
  });
}

export type ReleasedStall = {
  id: string;
  type: string;
  attempt: number;
};

export async function releaseStalledJob(
  bullJobId: string,
  staleBefore: Date,
): Promise<ReleasedStall | null> {
  return prisma.$transaction(async (tx) => {
    const job = await tx.job.findFirst({
      where: { bullJobId },
      select: { id: true, status: true, type: true },
    });

    if (!job || job.status === "COMPLETED" || job.status === "FAILED") {
      return null;
    }

    const activeAttempt = await tx.jobAttempt.findFirst({
      where: {
        jobId: job.id,
        status: "ACTIVE",
        startedAt: { lte: staleBefore },
      },
      orderBy: { attemptNumber: "desc" },
      select: { attemptNumber: true },
    });

    const closed = await tx.jobAttempt.updateMany({
      where: {
        jobId: job.id,
        status: "ACTIVE",
        startedAt: { lte: staleBefore },
      },
      data: {
        status: "FAILED",
        error: INTERRUPTED_ATTEMPT_ERROR,
        completedAt: new Date(),
      },
    });

    if (closed.count === 0) {
      return null;
    }

    const openAttempts = await tx.jobAttempt.count({
      where: {
        jobId: job.id,
        status: "ACTIVE",
      },
    });

    if (openAttempts === 0 && job.status === "ACTIVE") {
      await tx.job.update({
        where: { id: job.id },
        data: {
          status: "WAITING",
          error: INTERRUPTED_ATTEMPT_ERROR,
        },
      });
    }

    return {
      id: job.id,
      type: job.type,
      attempt: activeAttempt?.attemptNumber ?? 1,
    };
  });
}

export function isMissingJob(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025";
}

export function setBullJobId(id: string, bullJobId: string) {
  return prisma.job.update({
    where: { id },
    data: { bullJobId },
  });
}

export function findJobForRetry(id: string, userId?: string) {
  return prisma.job.findFirst({
    where: {
      id,
      ...(userId ? { userId } : {}),
    },
    select: {
      id: true,
      type: true,
      payload: true,
      status: true,
      attemptsMade: true,
      maxAttempts: true,
      priority: true,
    },
  });
}

export async function claimFailedJob(id: string, userId?: string) {
  const claimed = await prisma.job.updateMany({
    where: {
      id,
      status: "FAILED",
      ...(userId ? { userId } : {}),
    },
    data: {
      status: "WAITING",
      error: null,
      result: Prisma.DbNull,
      completedAt: null,
      delayMs: 0,
      scheduledFor: null,
    },
  });

  return claimed.count === 1;
}

export async function findJobs(input: {
  status?: JobStatus;
  type?: string;
  userId?: string;
  idContains?: string;
  skip: number;
  take: number;
}) {
  const idContains = input.idContains?.replace(/[\\%_]/g, "") ?? "";
  let matchedIds: string[] | undefined;

  if (idContains.length > 0) {
    matchedIds = await findJobIdsByText({
      idContains,
      ...(input.status ? { status: input.status } : {}),
      ...(input.type ? { type: input.type } : {}),
      ...(input.userId ? { userId: input.userId } : {}),
    });

    if (matchedIds.length === 0) {
      return { items: [], total: 0 };
    }
  }

  const where: Prisma.JobWhereInput = {
    ...(input.status ? { status: input.status } : {}),
    ...(input.type ? { type: input.type } : {}),
    ...(input.userId ? { userId: input.userId } : {}),
    ...(matchedIds ? { id: { in: matchedIds } } : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.job.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: input.skip,
      take: input.take,
      select: jobListSelect,
    }),
    prisma.job.count({ where }),
  ]);

  return { items, total };
}

export async function countJobs(userId?: string) {
  const groups = await prisma.job.groupBy({
    by: ["status"],
    where: {
      ...(userId ? { userId } : {}),
    },
    _count: { _all: true },
  });

  const counts = {
    WAITING: 0,
    DELAYED: 0,
    ACTIVE: 0,
    COMPLETED: 0,
    FAILED: 0,
  };

  for (const status of reportStatuses) {
    counts[status] = groups.find((group) => group.status === status)?._count._all ?? 0;
  }

  return {
    total: counts.WAITING + counts.DELAYED + counts.ACTIVE + counts.COMPLETED + counts.FAILED,
    waiting: counts.WAITING,
    delayed: counts.DELAYED,
    active: counts.ACTIVE,
    completed: counts.COMPLETED,
    failed: counts.FAILED,
  };
}

async function findJobIdsByText(input: {
  idContains: string;
  status?: JobStatus;
  type?: string;
  userId?: string;
}): Promise<string[]> {
  const filters = [Prisma.sql`id::text ILIKE ${"%" + input.idContains + "%"}`];

  if (input.userId) {
    filters.push(Prisma.sql`user_id = ${input.userId}::uuid`);
  }

  if (input.status) {
    filters.push(Prisma.sql`status::text = ${input.status}`);
  }

  if (input.type) {
    filters.push(Prisma.sql`type = ${input.type}`);
  }

  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id::text AS id FROM jobs WHERE ${Prisma.join(filters, " AND ")}
  `;

  return rows.map((row) => row.id);
}

export function findJobById(id: string, userId?: string) {
  return prisma.job.findFirst({
    where: {
      id,
      ...(userId ? { userId } : {}),
    },
    select: jobDetailSelect,
  });
}

const jobAttemptSelect = {
  id: true,
  attemptNumber: true,
  status: true,
  error: true,
  startedAt: true,
  completedAt: true,
} satisfies Prisma.JobAttemptSelect;

export function findJobAttempts(jobId: string) {
  return prisma.jobAttempt.findMany({
    where: { jobId },
    orderBy: { attemptNumber: "asc" },
    select: jobAttemptSelect,
  });
}

export function findJobId(id: string, userId?: string) {
  return prisma.job.findFirst({
    where: {
      id,
      ...(userId ? { userId } : {}),
    },
    select: { id: true },
  });
}

export function findJobOwner(id: string) {
  return prisma.job.findUnique({
    where: { id },
    select: {
      userId: true,
      user: {
        select: { role: true },
      },
    },
  });
}

const REPORT_FAILURE_LIMIT = 10;

const reportStatuses = ["WAITING", "DELAYED", "ACTIVE", "COMPLETED", "FAILED"] as const satisfies readonly JobStatus[];

export async function summarizeJobs(input: {
  excludeJobId: string;
  from?: Date;
  to?: Date;
  userId?: string;
}) {
  const createdAt: Prisma.DateTimeFilter = {
    ...(input.from ? { gte: input.from } : {}),
    ...(input.to ? { lte: input.to } : {}),
  };
  const where: Prisma.JobWhereInput = {
    id: { not: input.excludeJobId },
    ...(input.from || input.to ? { createdAt } : {}),
    ...(input.userId ? { userId: input.userId } : {}),
  };

  const [statusGroups, typeGroups, recentFailures] = await prisma.$transaction([
    prisma.job.groupBy({
      by: ["status"],
      where,
      _count: { _all: true },
    }),
    prisma.job.groupBy({
      by: ["type"],
      where,
      _count: { _all: true },
    }),
    prisma.job.findMany({
      where: { ...where, status: "FAILED" },
      orderBy: [{ completedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      take: REPORT_FAILURE_LIMIT,
      select: {
        id: true,
        type: true,
        error: true,
        completedAt: true,
      },
    }),
  ]);

  const byStatus = {
    WAITING: 0,
    DELAYED: 0,
    ACTIVE: 0,
    COMPLETED: 0,
    FAILED: 0,
  };

  for (const status of reportStatuses) {
    byStatus[status] = statusGroups.find((group) => group.status === status)?._count._all ?? 0;
  }

  const byType = typeGroups
    .slice()
    .sort((left, right) => left.type.localeCompare(right.type))
    .map((group) => ({
      type: group.type,
      count: group._count._all,
    }));

  return { byStatus, byType, recentFailures };
}
