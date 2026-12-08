import { Resend } from "resend";
import type { EmailAdapter, EmailContent } from "./types";

export function createResendAdapter(): EmailAdapter {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    throw new Error("RESEND_API_KEY is not defined in environment variables");
  }

  const resend = new Resend(apiKey);

  return {
    async sendEmail(content: EmailContent): Promise<boolean> {
      try {
        // `send` resolves (it does not reject) on API-level failures such as a
        // refused sender, so the outcome is in `error`, not in a thrown exception.
        // Log only the provider's name and message: never addresses or content.
        const { error } = await resend.emails.send({
          to: content.to,
          from: content.from!,
          subject: content.subject,
          text: content.text,
          html: content.html,
        });
        if (error) {
          console.error("Error sending email via Resend:", {
            name: error.name,
            message: error.message,
          });
          return false;
        }
        return true;
      } catch (error) {
        console.error("Error sending email via Resend:", error);
        return false;
      }
    },
  };
}
