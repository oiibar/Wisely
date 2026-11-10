import { Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { AppConfig } from '../config/configuration';

export const MAIL_TRANSPORT = Symbol('MAIL_TRANSPORT');

export interface OutgoingMail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Minimal port so the rest of the app never depends on nodemailer directly. */
export interface MailTransport {
  send(mail: OutgoingMail): Promise<void>;
}

class LogTransport implements MailTransport {
  private readonly logger = new Logger('Mail');

  async send(mail: OutgoingMail): Promise<void> {
    // Body is logged in full on purpose: this transport is for local dev/test only.
    this.logger.log(`To: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}`);
  }
}

class SmtpTransport implements MailTransport {
  private readonly transporter: nodemailer.Transporter;

  constructor(
    private readonly from: string,
    smtp: AppConfig['mail']['smtp'],
  ) {
    this.transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: smtp.user ? { user: smtp.user, pass: smtp.password } : undefined,
      connectionTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }

  async send(mail: OutgoingMail): Promise<void> {
    await this.transporter.sendMail({ from: this.from, ...mail });
  }
}

export function createMailTransport(config: AppConfig['mail']): MailTransport {
  return config.transport === 'smtp'
    ? new SmtpTransport(config.from, config.smtp)
    : new LogTransport();
}
