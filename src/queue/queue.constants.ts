import type { DefaultJobOptions } from "bullmq";

export const QUEUE_NAME = "queueflow-default";

export const JOB_TYPES = [
  "SEND_EMAIL",
  "CSV_PROCESSING",
  "GENERATE_REPORT",
  "DATA_PROCESSING",
] as const;

export type JobType = (typeof JOB_TYPES)[number];

// BullMQ treats 0 as "no explicit priority". Those jobs run before prioritized
// jobs. Among prioritized jobs, a lower number runs first. The maximum is 2^21 - 1.
export const MAX_PRIORITY = 2 ** 21 - 1;

export const MAX_DELAY_MS = 24 * 60 * 60 * 1000;

// Delay before retry n is 2^(n-1) seconds: 1s, then 2s, then 4s.
export const RETRY_BACKOFF_MS = 1000;

export const defaultJobOptions = {
  removeOnComplete: false,
  removeOnFail: false,
  backoff: {
    type: "exponential",
    delay: RETRY_BACKOFF_MS,
  },
} satisfies DefaultJobOptions;

export type QueueJobData = {
  type: string;
  payload: unknown;
  jobId: string;
  attemptOffset: number;
};
