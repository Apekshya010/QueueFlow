import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { parseResend, parseVerify } from "../src/modules/auth/auth.service.js";

describe("email verification input", () => {
  it("rejects a missing verification token", () => {
    expect(() => parseVerify({})).toThrow(ZodError);
  });

  it("rejects a resend without a valid email", () => {
    expect(() => parseResend({ email: "not-an-email" })).toThrow(ZodError);
  });
});
