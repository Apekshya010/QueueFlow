import type { Prisma } from "../generated/prisma/client.js";

export async function csvProcessingProcessor(
  _payload: unknown,
  jobId: string,
): Promise<Prisma.InputJsonObject> {
  console.log(`CSV_PROCESSING processor ran for job ${jobId}`);

  return { message: "CSV_PROCESSING processor ran" };
}
