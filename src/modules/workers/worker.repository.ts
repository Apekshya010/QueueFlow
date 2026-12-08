import { prisma } from "../../config/database.js";

export type HeartbeatRow = {
  id: string;
  name: string;
  pid: number;
  concurrency: number;
  lastSeenAt: Date;
};

const heartbeatSelect = {
  id: true,
  name: true,
  pid: true,
  concurrency: true,
  lastSeenAt: true,
} as const;

export async function saveHeartbeat(input: {
  id: string | null;
  name: string;
  pid: number;
  concurrency: number;
}): Promise<string> {
  const lastSeenAt = new Date();

  if (input.id) {
    const updated = await prisma.workerHeartbeat.updateMany({
      where: { id: input.id },
      data: {
        name: input.name,
        pid: input.pid,
        concurrency: input.concurrency,
        lastSeenAt,
      },
    });

    if (updated.count === 1) {
      return input.id;
    }
  }

  const created = await prisma.workerHeartbeat.create({
    data: {
      name: input.name,
      pid: input.pid,
      concurrency: input.concurrency,
      lastSeenAt,
    },
    select: { id: true },
  });

  return created.id;
}

export function listHeartbeats(): Promise<HeartbeatRow[]> {
  return prisma.workerHeartbeat.findMany({
    orderBy: { lastSeenAt: "desc" },
    select: heartbeatSelect,
  });
}

export function findHeartbeat(id: string): Promise<HeartbeatRow | null> {
  return prisma.workerHeartbeat.findUnique({
    where: { id },
    select: heartbeatSelect,
  });
}
