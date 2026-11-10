import { Inject, Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { MAIL_TRANSPORT, MailTransport, OutgoingMail } from './mail.transport';

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Transactional e-mails. Sending failures are logged, never thrown: a mail
 * provider outage must not break signup or password reset request handling.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly appUrl: string;

  constructor(
    @Inject(MAIL_TRANSPORT) private readonly transport: MailTransport,
    config: AppConfigService,
  ) {
    this.appUrl = config.get('appUrl').replace(/\/+$/, '');
  }

  async sendEmailVerification(to: string, username: string, token: string): Promise<void> {
    const url = `${this.appUrl}/verify-email?token=${encodeURIComponent(token)}`;
    await this.deliver({
      to,
      subject: 'Verify your Wisely e-mail address',
      text: [
        `Hi ${username},`,
        '',
        'Confirm your e-mail address to finish setting up your Wisely account:',
        url,
        '',
        'If you did not create an account, you can ignore this message.',
      ].join('\n'),
      html: this.layout(
        `Hi ${escapeHtml(username)},`,
        'Confirm your e-mail address to finish setting up your Wisely account.',
        url,
        'Verify e-mail',
        'If you did not create an account, you can ignore this message.',
      ),
    });
  }

  async sendPasswordReset(to: string, username: string, token: string): Promise<void> {
    const url = `${this.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
    await this.deliver({
      to,
      subject: 'Reset your Wisely password',
      text: [
        `Hi ${username},`,
        '',
        'Someone requested a password reset for this account. Use the link below to choose a new password:',
        url,
        '',
        'The link expires soon and can be used once. If this was not you, no action is needed.',
      ].join('\n'),
      html: this.layout(
        `Hi ${escapeHtml(username)},`,
        'Someone requested a password reset for this account. Use the button below to choose a new password.',
        url,
        'Reset password',
        'The link expires soon and can be used once. If this was not you, no action is needed.',
      ),
    });
  }

  private async deliver(mail: OutgoingMail): Promise<void> {
    try {
      await this.transport.send(mail);
    } catch (error) {
      // Log the recipient domain only; addresses are personal data.
      const domain = mail.to.split('@')[1] ?? 'unknown';
      this.logger.error(`Failed to send "${mail.subject}" to *@${domain}`, (error as Error).stack);
    }
  }

  private layout(greeting: string, body: string, url: string, cta: string, footer: string) {
    const safeUrl = escapeHtml(url);
    return `<!doctype html>
<html><body style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0A092D;color:#fff;padding:32px">
  <div style="max-width:520px;margin:0 auto;background:#2E3856;border-radius:12px;padding:32px">
    <h1 style="margin:0 0 16px;font-size:22px">Wisely</h1>
    <p>${greeting}</p>
    <p>${escapeHtml(body)}</p>
    <p style="margin:24px 0"><a href="${safeUrl}" style="background:#423ED8;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;display:inline-block">${escapeHtml(cta)}</a></p>
    <p style="font-size:12px;color:#A8B1FF">Or paste this link into your browser:<br>${safeUrl}</p>
    <p style="font-size:12px;color:#A8B1FF">${escapeHtml(footer)}</p>
  </div>
</body></html>`;
  }
}
