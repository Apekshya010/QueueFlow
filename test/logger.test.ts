import { describe, expect, it } from "vitest";
import { createLogger, logJob } from "../src/utils/logger.js";

describe("job logs", () => {
  it("includes the job id and the type when a job fails", () => {
    const lines: string[] = [];
    logJob(
      { jobId: "abc-123", type: "SEND_EMAIL", attempt: 2, outcome: "failed" },
      { log: createLogger({ write: (line) => lines.push(line) }) },
    );

    const line = lines.join("");
    expect(line).toContain("abc-123");
    expect(line).toContain("SEND_EMAIL");
    expect(line).toContain("failed");
    expect(line).toContain('"attempt":2');
  });

  it("redacts passwords and payloads", () => {
    const lines: string[] = [];
    const log = createLogger({ write: (line) => lines.push(line) });

    log.info(
      {
        password: "super-secret-password",
        payload: { to: "ada@example.com", body: "secret-body" },
      },
      "login",
    );

    const line = lines.join("");
    expect(line).not.toContain("super-secret-password");
    expect(line).not.toContain("secret-body");
    expect(line).toContain("[Redacted]");
  });
});
