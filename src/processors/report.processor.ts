import type { Prisma } from "../generated/prisma/client.js";

export async function generateReportProcessor(
  _payload: unknown,
  jobId: string,
): Promise<Prisma.InputJsonObject> {
  console.log(`GENERATE_REPORT processor ran for job ${jobId}`);

  return { message: "GENERATE_REPORT processor ran" };
}
