import { Injectable, Logger } from '@nestjs/common';
import { BrevoService } from '../../../shared/modules/external/services/brevo.service';
import { ACCOUNT_DELETED_EMAIL_SUBJECT } from '../../../shared/constants/account-deletion.constants';
import { displayNameOrUndefined } from '../../../shared/utils/greeting-name.util';
import { buildAccountDeletedEmailHtml } from '../emails/account-deleted-email';
import { ErasedAccount } from '../interfaces/user-erasure.interface';

/**
 * Sends the one "your account is deleted" email, to the address read before
 * the account's rows were removed. A plain Brevo send (no Brevo template).
 * A failure is logged and never undoes or blocks the deletion.
 */
@Injectable()
export class AccountDeletedEmailService {
  private readonly logger = new Logger(AccountDeletedEmailService.name);

  constructor(private readonly brevoService: BrevoService) {}

  async sendDeletionConfirmation(
    account: ErasedAccount,
    deletedOn: Date,
  ): Promise<void> {
    try {
      await this.brevoService.sendRawEmail({
        to: [
          {
            email: account.email,
            name: displayNameOrUndefined(account.fullName),
          },
        ],
        subject: ACCOUNT_DELETED_EMAIL_SUBJECT,
        htmlContent: buildAccountDeletedEmailHtml({
          fullName: account.fullName,
          deletedOn,
          forfeitedProEndsOn: account.forfeitedProEndsOn,
        }),
      });
    } catch (error) {
      this.logger.error(
        JSON.stringify({
          event: 'user_erasure.email_failed',
          userId: account.userId,
          errorMessage: error instanceof Error ? error.message : String(error),
        }),
      );
    }
  }
}
