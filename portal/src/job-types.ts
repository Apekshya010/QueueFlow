export const JOB_TYPES = [
  "SEND_EMAIL",
  "CSV_PROCESSING",
  "GENERATE_REPORT",
  "DATA_PROCESSING",
] as const;

export type JobTypeName = (typeof JOB_TYPES)[number];

export const JOB_STATUSES = ["waiting", "delayed", "active", "completed", "failed"] as const;

export type JobStatusName = (typeof JOB_STATUSES)[number];

export type JobSummary = {
  id: string;
  type: string;
  status: string;
  attemptsMade: number;
  maxAttempts: number;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  createdBy?: { id: string; name: string; email: string } | null;
};

export type JobDetail = JobSummary & {
  payload: unknown;
  result: unknown;
  error: string | null;
  priority: number;
  delayMs: number;
  scheduledFor: string | null;
};

export type JobAttempt = {
  id: string;
  attemptNumber: number;
  status: string;
  error: string | null;
  startedAt: string;
  completedAt: string | null;
};

export type JobList = {
  items: JobSummary[];
  page: number;
  pageSize: number;
  total: number;
};

export type JobOverview = {
  total: number;
  waiting: number;
  delayed: number;
  active: number;
  completed: number;
  failed: number;
};

export const SAMPLE_PAYLOADS: Record<(typeof JOB_TYPES)[number], string> = {
  SEND_EMAIL: `{
  "to": "test@example.com",
  "subject": "Welcome",
  "body": "Welcome to QueueFlow!"
}`,
  CSV_PROCESSING: `{
  "fileName": "employees.csv"
}`,
  GENERATE_REPORT: `{}`,
  DATA_PROCESSING: `{
  "operation": "normalize-emails",
  "fileName": "employees.csv"
}`,
};

export function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  if (typeof value === "string") {
    return value;
  }

  return JSON.stringify(value, null, 2);
}

export function formatWhen(value: string | null): string {
  if (!value) {
    return "—";
  }

  return new Date(value).toLocaleString();
}
