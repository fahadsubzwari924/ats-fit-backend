import { Injectable } from '@nestjs/common';
import { UserErasureService } from './user-erasure.service';
import { AccountFilePurgeService } from './account-file-purge.service';
import { AccountDeletedEmailService } from './account-deleted-email.service';

/**
 * `DELETE /users/me` (TODO 10). Immediate, no grace period:
 * 1. one transaction removes the rows (and refuses while Pro renews);
 * 2. after the commit, the S3 files are deleted and one email is sent, to
 *    the address read inside the transaction. Neither can undo step 1.
 * Signing out everywhere is the row deletion itself: every access token is
 * checked against `users` on each request (`JwtStrategy.validate`), and
 * there are no refresh tokens.
 */
@Injectable()
export class AccountDeletionService {
  constructor(
    private readonly userErasureService: UserErasureService,
    private readonly accountFilePurgeService: AccountFilePurgeService,
    private readonly accountDeletedEmailService: AccountDeletedEmailService,
  ) {}

  async deleteAccount(userId: string): Promise<void> {
    const erasedAccount = await this.userErasureService.eraseAccount(userId);
    const deletedOn = new Date();
    await Promise.all([
      this.accountFilePurgeService.purgeFiles(userId, erasedAccount.files),
      this.accountDeletedEmailService.sendDeletionConfirmation(
        erasedAccount,
        deletedOn,
      ),
    ]);
  }
}
