import { describe, expect, it, vi } from "vitest";
import { JOB_TYPES } from "../src/queue/queue.constants.js";

vi.mock("../src/config/database.js", () => ({
  prisma: {
    emailLog: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
  },
  disconnectDatabase: vi.fn(),
}));

import { prisma } from "../src/config/database.js";
import { processors } from "../src/processors/index.js";
import { sendEmailProcessor } from "../src/processors/email.processor.js";

describe("processors", () => {
  it("registers all four job types", () => {
    expect(Object.keys(processors).sort()).toEqual([...JOB_TYPES].sort());

    for (const type of JOB_TYPES) {
      expect(processors[type]).toEqual(expect.any(Function));
    }
  });

  it("throws when SEND_EMAIL is missing to", async () => {
    await expect(
      sendEmailProcessor({ subject: "Hi", body: "Hello" }, "job-1"),
    ).rejects.toThrow("Missing required field: to");
    expect(vi.mocked(prisma.emailLog.findUnique)).not.toHaveBeenCalled();
  });
});
