import "server-only";
import { SendEmailCommand, SESv2Client } from "@aws-sdk/client-sesv2";
import nodemailer, { type Transporter } from "nodemailer";
import type { EmailMessage, Mailer } from "./index";

const globalForMail = globalThis as unknown as { clientoroMailer?: Mailer };

function transportMailer(transport: Transporter, from: string): Mailer {
  return {
    async send(message: EmailMessage) {
      await transport.sendMail({
        from,
        to: message.to,
        replyTo: message.replyTo,
        subject: message.subject,
        html: message.html,
        text: message.text,
        attachments: message.attachments?.map((a) => ({
          filename: a.filename,
          content: Buffer.from(a.content),
          contentType: a.contentType,
        })),
      });
    },
  };
}

/**
 * EMAIL_PROVIDER: smtp (Mailpit in docker compose), ses, or log (prints only
 * the recipient and subject, never the body, which can hold private links).
 */
export function getMailer(): Mailer {
  if (!globalForMail.clientoroMailer) {
    const from = process.env.EMAIL_FROM || "Clientoro <no-reply@localhost>";
    const provider = process.env.EMAIL_PROVIDER || "smtp";
    if (provider === "log") {
      globalForMail.clientoroMailer = {
        async send(message) {
          console.info(`[email] to=${[message.to].flat().join(",")} subject="${message.subject}"`);
        },
      };
    } else if (provider === "ses") {
      const sesClient = new SESv2Client({
        region: process.env.SES_REGION || process.env.AWS_REGION,
      });
      globalForMail.clientoroMailer = transportMailer(
        nodemailer.createTransport({ SES: { sesClient, SendEmailCommand } }),
        from,
      );
    } else {
      globalForMail.clientoroMailer = transportMailer(
        nodemailer.createTransport(process.env.SMTP_URL || "smtp://localhost:1025"),
        from,
      );
    }
  }
  return globalForMail.clientoroMailer;
}
