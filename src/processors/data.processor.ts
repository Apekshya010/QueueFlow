import type { Prisma } from "../generated/prisma/client.js";
import { logger } from "../utils/logger.js";
import { readSampleTable } from "./csv.processor.js";

const NORMALIZE_EMAILS = "normalize-emails";
const DEFAULT_FILE_NAME = "employees.csv";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function dataProcessingProcessor(
  payload: unknown,
  jobId: string,
): Promise<Prisma.InputJsonObject> {
  const operation = readOperation(payload);

  if (operation !== NORMALIZE_EMAILS) {
    throw new Error(`Unsupported operation: ${operation}`);
  }

  const fileName = readFileName(payload);
  const table = await readSampleTable(fileName);
  const emailIndex = table.columns.indexOf("email");

  if (emailIndex < 0) {
    throw new Error("CSV is missing an email column");
  }

  let outputRows = 0;
  let invalidRows = 0;

  for (const row of table.rows) {
    const email = (row[emailIndex] ?? "").trim().toLowerCase();

    if (EMAIL_PATTERN.test(email)) {
      outputRows += 1;
    } else {
      invalidRows += 1;
    }
  }

  logger.info(
    { jobId, type: "DATA_PROCESSING", inputRows: table.rows.length, invalidRows },
    `DATA_PROCESSING job ${jobId} read ${table.rows.length} rows`,
  );

  return {
    inputRows: table.rows.length,
    outputRows,
    invalidRows,
  };
}

function readOperation(payload: unknown): string {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw new Error("Missing required field: operation");
  }

  const value = (payload as Record<string, unknown>).operation;

  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error("Missing required field: operation");
  }

  return value.trim();
}

function readFileName(payload: unknown): string {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return DEFAULT_FILE_NAME;
  }

  const value = (payload as Record<string, unknown>).fileName;

  if (value === undefined) {
    return DEFAULT_FILE_NAME;
  }

  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error("Missing required field: fileName");
  }

  return value.trim();
}
