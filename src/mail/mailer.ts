import nodemailer from "nodemailer";
import { z } from "zod";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

const mailSchema = z.object({
  to: z.email(),
  subject: z.string().trim().min(1).max(200),
  text: z.string().min(1),
  html: z.string().min(1),
});

export type MailMessage = z.infer<typeof mailSchema>;

export class MailError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MailError";
  }
}

export async function sendMail(message: MailMessage): Promise<void> {
  const mail = mailSchema.parse(message);

  if (env.MAIL_TRANSPORT === "resend") {
    await sendWithResend(mail);
  } else {
    await sendWithSmtp(mail);
  }

  logger.info({ to: mail.to, subject: mail.subject, transport: env.MAIL_TRANSPORT }, "Mail sent");
}

async function sendWithSmtp(mail: MailMessage): Promise<void> {
  const transport = nodemailer.createTransport({
    host: env.MAIL_HOST,
    port: env.MAIL_PORT,
    secure: false,
  });

  try {
    await transport.sendMail({
      from: env.MAIL_FROM,
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "SMTP send failed";
    throw new MailError(`Could not send mail through SMTP: ${detail}`);
  } finally {
    transport.close();
  }
}

async function sendWithResend(mail: MailMessage): Promise<void> {
  const apiKey = env.RESEND_API_KEY;

  if (!apiKey) {
    throw new MailError("RESEND_API_KEY is required to send mail with Resend");
  }

  let response: Response;

  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: [mail.to],
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
      }),
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Resend request failed";
    throw new MailError(`Could not send mail through Resend: ${detail}`);
  }

  if (!response.ok) {
    throw new MailError(`Could not send mail through Resend: HTTP ${response.status}`);
  }
}
