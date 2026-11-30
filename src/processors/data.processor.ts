import type { Prisma } from "../generated/prisma/client.js";

export async function dataProcessingProcessor(
  _payload: unknown,
  jobId: string,
): Promise<Prisma.InputJsonObject> {
  console.log(`DATA_PROCESSING processor ran for job ${jobId}`);

  return { message: "DATA_PROCESSING processor ran" };
}
