import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Prisma } from "../generated/prisma/client.js";
import { logger } from "../utils/logger.js";

const DEFAULT_FILE_NAME = "employees.csv";
const PREVIEW_LIMIT = 5;

export async function csvProcessingProcessor(
  payload: unknown,
  jobId: string,
): Promise<Prisma.InputJsonObject> {
  const fileName = readFileName(payload);
  const holdMs = readHoldMs(payload);

  if (holdMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, holdMs));
  }

  const table = await readSampleTable(fileName);
  const preview = table.rows.slice(0, PREVIEW_LIMIT).map((row) => {
    const record: Record<string, string> = {};

    table.columns.forEach((column, index) => {
      record[column] = row[index] ?? "";
    });

    return record;
  });

  logger.info(
    { jobId, type: "CSV_PROCESSING", rowCount: table.rows.length },
    `CSV_PROCESSING job ${jobId} read ${table.rows.length} rows`,
  );

  return {
    rowCount: table.rows.length,
    columns: table.columns,
    preview,
  };
}

function readHoldMs(payload: unknown): number {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return 0;
  }

  const value = (payload as Record<string, unknown>).holdMs;

  if (value === undefined) {
    return 0;
  }

  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 5000) {
    throw new Error("holdMs must be an integer from 0 to 5000");
  }

  return value;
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

export async function readSampleTable(fileName: string): Promise<{ columns: string[]; rows: string[][] }> {
  const filePath = resolveSamplePath(fileName);
  const text = await readSample(filePath, fileName);
  return parseCsv(text);
}

function resolveSamplePath(fileName: string): string {
  const samplesDir = path.resolve(process.cwd(), "samples");
  const resolved = path.resolve(samplesDir, fileName);
  const relative = path.relative(samplesDir, resolved);

  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("fileName must stay inside samples");
  }

  return resolved;
}

async function readSample(filePath: string, fileName: string): Promise<string> {
  try {
    return await readFile(filePath, "utf8");
  } catch (error) {
    if (isCode(error, "ENOENT") || isCode(error, "EISDIR")) {
      throw new Error(`CSV file not found: ${fileName}`);
    }

    throw error;
  }
}

function parseCsv(text: string): { columns: string[]; rows: string[][] } {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const records = parseRecords(source).filter((row) => row.some((cell) => cell.trim().length > 0));

  if (records.length === 0) {
    throw new Error("CSV file is empty");
  }

  const header = records[0];

  if (!header) {
    throw new Error("CSV header is invalid");
  }

  const columns = header.map((cell) => cell.trim());

  if (columns.length === 0 || columns.some((column) => column.length === 0)) {
    throw new Error("CSV header is invalid");
  }

  const seen = new Set<string>();

  for (const column of columns) {
    if (seen.has(column)) {
      throw new Error("CSV header is invalid");
    }

    seen.add(column);
  }

  const rows = records.slice(1).map((row, index) => {
    if (row.length !== columns.length) {
      throw new Error(`CSV row ${index + 2} has the wrong number of columns`);
    }

    return row.map((cell) => cell.trim());
  });

  return { columns, rows };
}

function parseRecords(text: string): string[][] {
  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char ?? "";
      }

      continue;
    }

    if (char === '"') {
      inQuotes = true;
      continue;
    }

    if (char === ",") {
      row.push(field);
      field = "";
      continue;
    }

    if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") {
        index += 1;
      }

      row.push(field);
      records.push(row);
      row = [];
      field = "";
      continue;
    }

    field += char ?? "";
  }

  if (inQuotes) {
    throw new Error("CSV file is invalid");
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    records.push(row);
  }

  return records;
}

function isCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}
