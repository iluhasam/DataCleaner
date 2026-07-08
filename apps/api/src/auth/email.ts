import nodemailer from "nodemailer";
import { env } from "../env";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface EmailSender {
  readonly id: string;
  send(msg: EmailMessage): Promise<void>;
}

/** Dev sender: never sends real email — logs the message (the magic link) to the console. */
const devLogSender: EmailSender = {
  id: "dev-log",
  async send(msg) {
    console.log(`[email:dev-log] to=${msg.to} subject="${msg.subject}"\n${msg.text}`);
  },
};

function smtpSender(): EmailSender {
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT ?? 587,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
  return {
    id: "smtp",
    async send(msg) {
      await transport.sendMail({ from: env.EMAIL_FROM, to: msg.to, subject: msg.subject, text: msg.text });
    },
  };
}

export const emailSender: EmailSender =
  env.EMAIL_PROVIDER === "smtp" && env.SMTP_HOST ? smtpSender() : devLogSender;

/** In dev-log mode we surface the link to the client so login works without real email. */
export const emailIsDevLog = emailSender.id === "dev-log";
