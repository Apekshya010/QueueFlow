import type { Prisma } from "../generated/prisma/client.js";
import type { JobType } from "../queue/queue.constants.js";
import { csvProcessingProcessor } from "./csv.processor.js";
import { dataProcessingProcessor } from "./data.processor.js";
import { sendEmailProcessor } from "./email.processor.js";
import { generateReportProcessor } from "./report.processor.js";

export type JobProcessor = (
  payload: unknown,
  jobId: string,
) => Promise<Prisma.InputJsonObject>;

const registeredProcessors = {
  SEND_EMAIL: sendEmailProcessor,
  CSV_PROCESSING: csvProcessingProcessor,
  GENERATE_REPORT: generateReportProcessor,
  DATA_PROCESSING: dataProcessingProcessor,
} satisfies Record<JobType, JobProcessor>;

export const processors: Record<string, JobProcessor> = registeredProcessors;
