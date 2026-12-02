import { getQueue } from "../../queue/queue.factory.js";
import { findRegisteredQueue, listRegisteredQueues, type RegisteredQueue } from "./queue.registry.js";

const COUNT_TYPES = ["waiting", "active", "completed", "failed", "delayed"] as const;

export type QueueDescription = RegisteredQueue & {
  paused: boolean;
};

export type QueueStats = Record<(typeof COUNT_TYPES)[number], number>;

export async function listQueues(): Promise<QueueDescription[]> {
  const paused = await getQueue().isPaused();
  return listRegisteredQueues().map((queue) => ({ ...queue, paused }));
}

export async function getQueueDescription(id: string): Promise<QueueDescription | null> {
  const queue = findRegisteredQueue(id);

  if (!queue) {
    return null;
  }

  return {
    ...queue,
    paused: await getQueue().isPaused(),
  };
}

export async function getQueueStats(id: string): Promise<QueueStats | null> {
  const queue = findRegisteredQueue(id);

  if (!queue) {
    return null;
  }

  const counts = await getQueue().getJobCounts(...COUNT_TYPES);

  return {
    waiting: counts.waiting ?? 0,
    active: counts.active ?? 0,
    completed: counts.completed ?? 0,
    failed: counts.failed ?? 0,
    delayed: counts.delayed ?? 0,
  };
}

export async function pauseQueue(id: string): Promise<QueueDescription | null> {
  const queue = findRegisteredQueue(id);

  if (!queue) {
    return null;
  }

  await getQueue().pause();

  return {
    ...queue,
    paused: true,
  };
}

export async function resumeQueue(id: string): Promise<QueueDescription | null> {
  const queue = findRegisteredQueue(id);

  if (!queue) {
    return null;
  }

  await getQueue().resume();

  return {
    ...queue,
    paused: false,
  };
}
