import { env } from "../config/env.js";
import { sendMail } from "./mailer.js";

const to = process.argv[2] ?? "mailpit-test@queueflow.local";
const subject = `QueueFlow mailer test ${new Date().toISOString()}`;

await sendMail({
  to,
  subject,
  text: "QueueFlow can send mail.",
  html: "<p>QueueFlow can send mail.</p>",
});

if (env.MAIL_TRANSPORT === "smtp") {
  const inbox = await waitForMailpitMessage(subject);
  console.log(`Mailpit received "${inbox}"`);
} else {
  console.log(`Sent "${subject}" through Resend to ${to}`);
}

async function waitForMailpitMessage(expectedSubject: string): Promise<string> {
  const deadline = Date.now() + 10_000;

  while (Date.now() < deadline) {
    const response = await fetch("http://127.0.0.1:8025/api/v1/messages");

    if (response.ok) {
      const body = (await response.json()) as {
        messages?: Array<{ Subject?: string }>;
      };
      const match = body.messages?.find((message) => message.Subject === expectedSubject);

      if (match?.Subject) {
        return match.Subject;
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error(`Mailpit did not receive "${expectedSubject}"`);
}
