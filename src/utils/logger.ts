import pino, { type DestinationStream, type Logger } from "pino";

const REDACTED = "[Redacted]";

const REDACT_PATHS = [
  "password",
  "*.password",
  "*.*.password",
  "passwordHash",
  "*.passwordHash",
  "*.*.passwordHash",
  "payload",
  "*.payload",
  "*.*.payload",
  "authorization",
  "*.authorization",
  "headers.authorization",
  "*.headers.authorization",
  "req.headers.authorization",
  "RESEND_API_KEY",
  "*.RESEND_API_KEY",
];

export type JobOutcome =
  | "active"
  | "completed"
  | "failed"
  | "waiting"
  | "stalled"
  | "already_completed";

export type JobLog = {
  jobId: string;
  type: string;
  attempt: number;
  outcome: JobOutcome;
};

const outcomeText: Record<JobOutcome, string> = {
  active: "active",
  completed: "completed",
  failed: "failed",
  waiting: "waiting",
  stalled: "stalled",
  already_completed: "already completed",
};

export function createLogger(destination?: DestinationStream): Logger {
  return pino(
    {
      level: "info",
      redact: {
        paths: REDACT_PATHS,
        censor: REDACTED,
      },
    },
    destination ?? pino.destination({ dest: 1, sync: true }),
  );
}

export const logger = createLogger();

export function logJob(event: JobLog, options?: { detail?: string; log?: Logger }): void {
  const log = options?.log ?? logger;
  const text = outcomeText[event.outcome];
  const message = options?.detail
    ? `Job ${event.jobId} ${event.type} ${text}; ${options.detail}`
    : `Job ${event.jobId} ${event.type} ${text}`;

  log.info(
    {
      jobId: event.jobId,
      type: event.type,
      attempt: event.attempt,
      outcome: event.outcome,
    },
    message,
  );
}
