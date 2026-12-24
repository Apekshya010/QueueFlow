import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { sendMail } from "../src/mail/mailer.js";

describe("mailer", () => {
  it("rejects a message with an invalid recipient", async () => {
    await expect(
      sendMail({
        to: "not-an-email",
        subject: "Hello",
        text: "Hello",
        html: "<p>Hello</p>",
      }),
    ).rejects.toBeInstanceOf(ZodError);
  });
});
