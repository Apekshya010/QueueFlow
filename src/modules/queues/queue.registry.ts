import { QUEUE_NAME } from "../../queue/queue.constants.js";

export const DEFAULT_QUEUE_ID = "default";

export type RegisteredQueue = {
  id: string;
  name: string;
};

const queues: Record<string, RegisteredQueue> = {
  [DEFAULT_QUEUE_ID]: {
    id: DEFAULT_QUEUE_ID,
    name: QUEUE_NAME,
  },
};

export function listRegisteredQueues(): RegisteredQueue[] {
  return Object.values(queues);
}

export function findRegisteredQueue(id: string): RegisteredQueue | null {
  return queues[id] ?? null;
}
