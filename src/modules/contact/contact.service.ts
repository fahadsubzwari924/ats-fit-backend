import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BrevoService } from '../../shared/modules/external/services/brevo.service';
import { ContactThrottleService } from './contact-throttle.service';
import { SubmitContactDto } from './dto/submit-contact.dto';
import { CONTACT_EMAILS } from './constants/contact-emails.constants';
import {
  buildContactConfirmationHtml,
  buildContactNotificationHtml,
} from './emails/contact-emails';

@Injectable()
export class ContactService {
  private readonly logger = new Logger(ContactService.name);
  private readonly notificationEmail: string;
  private readonly fromEmail: string;
  private readonly fromName: string;

  constructor(
    private readonly brevoService: BrevoService,
    private readonly configService: ConfigService,
    private readonly contactThrottleService: ContactThrottleService,
  ) {
    this.notificationEmail =
      this.configService.get<string>('CONTACT_NOTIFICATION_EMAIL') ??
      'info@tairly.com';

    this.fromEmail =
      this.configService.get<string>('BREVO_FROM_EMAIL') ?? 'hello@tairly.com';
    this.fromName =
      this.configService.get<string>('BREVO_FROM_NAME') ?? 'Tairly';
  }

  async submit(dto: SubmitContactDto, clientIp: string): Promise<void> {
    this.contactThrottleService.recordSubmission(clientIp, dto.email);
    await this.sendOwnerNotification(dto);

    // The message has arrived by now, so a failed confirmation must not tell
    // the visitor that sending failed: they would send it again.
    try {
      await this.sendAutoReply(dto);
    } catch (error) {
      this.logger.error(
        'Contact confirmation email failed',
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  private async sendOwnerNotification(dto: SubmitContactDto): Promise<void> {
    await this.brevoService.sendRawEmail({
      to: [
        {
          email: this.notificationEmail,
          name: CONTACT_EMAILS.NOTIFICATION_RECIPIENT_NAME,
        },
      ],
      subject: `[Contact] ${dto.subject} — ${dto.name}`,
      htmlContent: buildContactNotificationHtml(dto),
      replyTo: { email: dto.email, name: dto.name },
    });
  }

  private async sendAutoReply(dto: SubmitContactDto): Promise<void> {
    await this.brevoService.sendRawEmail({
      to: [{ email: dto.email, name: dto.name }],
      subject: CONTACT_EMAILS.CONFIRMATION_SUBJECT,
      htmlContent: buildContactConfirmationHtml(dto),
    });
  }
}
