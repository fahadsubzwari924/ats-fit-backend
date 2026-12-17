import { Injectable } from '@nestjs/common';
import { UserErasureService } from './user-erasure.service';
import { AccountFilePurgeService } from './account-file-purge.service';
import { AccountDeletedEmailService } from './account-deleted-email.service';
import { PausedProCancellationService } from './paused-pro-cancellation.service';

/**
 * `DELETE /users/me` (TODO 10). Immediate, no grace period:
 * 1. refuse while Pro renews or retries (409), then cancel a paused Pro at
 *    Creem (502 and nothing deleted when that fails);
 * 2. one transaction removes the rows (checking the refusal again);
 * 3. after the commit, the S3 files are deleted and one email is sent, to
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
    private readonly pausedProCancellationService: PausedProCancellationService,
  ) {}

  async deleteAccount(userId: string): Promise<void> {
    await this.userErasureService.assertDeletable(userId);
    await this.pausedProCancellationService.cancelPausedPro(userId);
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
