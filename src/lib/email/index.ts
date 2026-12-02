export type EmailAttachment = { filename: string; content: Uint8Array; contentType: string };

export type EmailMessage = {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
};

export interface Mailer {
  send(message: EmailMessage): Promise<void>;
}

/** Keeps messages in memory. For tests. */
export function memoryMailer(): Mailer & { sent: EmailMessage[] } {
  const sent: EmailMessage[] = [];
  return {
    sent,
    async send(message) {
      sent.push(message);
    },
  };
}
