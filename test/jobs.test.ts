import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import type { JobStatus } from "../src/generated/prisma/client.js";

vi.mock("../src/modules/jobs/job.repository.js", () => ({
  findJobForRetry: vi.fn(),
  claimFailedJob: vi.fn(),
  setBullJobId: vi.fn(),
  createJob: vi.fn(),
  markJobFailed: vi.fn(),
  countJobs: vi.fn(),
  findJobAttempts: vi.fn(),
  findJobById: vi.fn(),
  findJobId: vi.fn(),
  findJobs: vi.fn(),
}));

vi.mock("../src/queue/queue.factory.js", () => ({
  addJob: vi.fn(),
  closeQueue: vi.fn(),
  getQueue: vi.fn(),
}));

import { addJob } from "../src/queue/queue.factory.js";
import { claimFailedJob, findJobForRetry, setBullJobId } from "../src/modules/jobs/job.repository.js";
import { parseSubmitJob, retryFailedJob } from "../src/modules/jobs/job.service.js";

const actor = { id: "6f1c1c5a-7c3e-4b2a-9d1e-2a4b6c8d0e1f", role: "ADMIN" as const };
const jobId = "11111111-1111-4111-8111-111111111111";

describe("job validation and retry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects a bad job body", () => {
    expect(() => parseSubmitJob({})).toThrow(ZodError);
    expect(() => parseSubmitJob({ type: "NOT_A_JOB", payload: {} })).toThrow(ZodError);
  });

  it("rejects retry unless the job is failed", async () => {
    for (const status of ["WAITING", "DELAYED", "ACTIVE", "COMPLETED"] as const) {
      vi.mocked(findJobForRetry).mockResolvedValue(retryRow(status));
      await expect(retryFailedJob(jobId, actor)).resolves.toEqual({ outcome: "conflict" });
    }

    expect(claimFailedJob).not.toHaveBeenCalled();

    vi.mocked(findJobForRetry).mockResolvedValue(retryRow("FAILED"));
    vi.mocked(claimFailedJob).mockResolvedValue(true);
    vi.mocked(addJob).mockResolvedValue({} as Awaited<ReturnType<typeof addJob>>);
    vi.mocked(setBullJobId).mockResolvedValue({
      id: jobId,
      status: "WAITING",
    } as Awaited<ReturnType<typeof setBullJobId>>);

    await expect(retryFailedJob(jobId, actor)).resolves.toEqual({
      outcome: "queued",
      id: jobId,
      status: "WAITING",
    });
  });
});

function retryRow(status: JobStatus) {
  return {
    id: jobId,
    type: "SEND_EMAIL",
    payload: { to: "test@example.com", subject: "Hi", body: "Hello" },
    status,
    attemptsMade: 1,
    maxAttempts: 3,
    priority: 0,
  };
}
