import { z } from "zod";
import { findHeartbeat, listHeartbeats, type HeartbeatRow } from "./worker.repository.js";

const HEALTHY_WITHIN_MS = 30_000;

const workerIdSchema = z.uuid();

export type PublicWorker = {
  id: string;
  name: string;
  pid: number;
  concurrency: number;
  lastSeenAt: string;
  healthy: boolean;
};

export function parseWorkerId(id: unknown): string {
  return workerIdSchema.parse(id);
}

export async function listWorkers(): Promise<PublicWorker[]> {
  const rows = await listHeartbeats();
  return rows.map((row) => toPublicWorker(row));
}

export async function getWorker(id: string): Promise<PublicWorker | null> {
  const row = await findHeartbeat(id);

  if (!row) {
    return null;
  }

  return toPublicWorker(row);
}

function toPublicWorker(row: HeartbeatRow): PublicWorker {
  return {
    id: row.id,
    name: row.name,
    pid: row.pid,
    concurrency: row.concurrency,
    lastSeenAt: row.lastSeenAt.toISOString(),
    healthy: Date.now() - row.lastSeenAt.getTime() <= HEALTHY_WITHIN_MS,
  };
}
