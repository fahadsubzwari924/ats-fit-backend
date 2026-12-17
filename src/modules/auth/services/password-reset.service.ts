import * as crypto from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { User, RegistrationType } from '../../../database/entities/user.entity';
import { PasswordResetToken } from '../../../database/entities/password-reset-token.entity';
import { BrevoService } from '../../../shared/modules/external/services/brevo.service';
import { BadRequestException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { matchesEmailIgnoringCase } from '../../../shared/utils/email-normalize.util';
import {
  displayNameOrUndefined,
  greetingName,
} from '../../../shared/utils/greeting-name.util';
import {
  GOOGLE_SIGN_IN_REMINDER,
  PASSWORD_RESET,
} from '../constants/password-reset.constants';
import { ResetRequestKind } from '../enums/reset-request-kind.enum';
import { buildGoogleSignInReminderHtml } from '../emails/google-sign-in-reminder-email';

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);
  private readonly passwordResetTemplateId: number;
  private readonly passwordChangedTemplateId: number;

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(PasswordResetToken)
    private readonly resetTokenRepository: Repository<PasswordResetToken>,
    private readonly brevoService: BrevoService,
    private readonly configService: ConfigService,
  ) {
    this.passwordResetTemplateId =
      this.configService.get<number>('BREVO_TEMPLATE_ID_PASSWORD_RESET') ?? 0;
    this.passwordChangedTemplateId =
      this.configService.get<number>('BREVO_TEMPLATE_ID_PASSWORD_CHANGED') ?? 0;
    if (!this.passwordResetTemplateId) {
      this.logger.warn('BREVO_TEMPLATE_ID_PASSWORD_RESET is not configured');
    }
    if (!this.passwordChangedTemplateId) {
      this.logger.warn('BREVO_TEMPLATE_ID_PASSWORD_CHANGED is not configured');
    }
  }

  async requestPasswordReset(email: string, ipAddress?: string): Promise<void> {
    const user = await this.userRepository.findOne({
      where: { email: matchesEmailIgnoringCase(email), is_active: true },
      select: ['id', 'email', 'full_name', 'registration_type'],
    });

    // Silent exit — never reveal whether an email exists
    if (!user) return;

    // A Google-only account has no password: it gets an email saying to
    // sign in with Google instead of a link. The HTTP response is the same.
    const kind =
      user.registration_type === RegistrationType.GENERAL
        ? ResetRequestKind.RESET_LINK
        : ResetRequestKind.GOOGLE_SIGN_IN_NOTICE;

    const frontendUrl = this.configService.get<string>(
      'FRONTEND_URL',
      'http://localhost:4200',
    );

    // Limits + token lifecycle in one transaction. Whatever happens, the
    // caller gets the same response, so a limit never reveals an account.
    const plainToken = await this.resetTokenRepository.manager.transaction(
      (manager) =>
        this.recordRequestWithinLimits(manager, user.id, kind, ipAddress),
    );
    if (!plainToken) return;

    if (kind === ResetRequestKind.GOOGLE_SIGN_IN_NOTICE) {
      await this.sendGoogleSignInReminder(user, frontendUrl);
      return;
    }

    const resetLink = `${frontendUrl}/reset-password?token=${plainToken}`;

    try {
      await this.brevoService.sendTransactionalEmail({
        to: [
          { email: user.email, name: displayNameOrUndefined(user.full_name) },
        ],
        templateId: this.passwordResetTemplateId,
        params: {
          userName: greetingName(user.full_name),
          resetLink,
          expiresIn: '1 hour',
        },
      });
      this.logger.log(`Password reset email sent for userId=${user.id}`);
    } catch (err) {
      this.logger.error(
        `Failed to send password reset email for userId=${user.id}`,
        (err as Error).message,
      );
      // Only the link that was never sent goes; the older ones stay
      // replaced (a failed send shouldn't revive a link we retired).
      await this.resetTokenRepository.delete({
        token_hash: hashResetToken(plainToken),
      });
    }
  }

  /**
   * Saves a token row for the request unless a limit is hit (then returns
   * null). For a reset link, older tokens of the user are marked replaced,
   * not deleted: they keep counting toward the per-user limit but no longer
   * work. A Google sign-in notice gets a row too, so those emails count
   * toward the same limits, but the row is born replaced and expired and its
   * plain token is never sent, so it can't reset anything.
   */
  private async recordRequestWithinLimits(
    manager: EntityManager,
    userId: string,
    kind: ResetRequestKind,
    ipAddress?: string,
  ): Promise<string | null> {
    const now = Date.now();
    // Row locks serialise concurrent requests for the same user.
    const recentForUser = await manager
      .createQueryBuilder(PasswordResetToken, 'token')
      .select('token.id')
      .where('token.user_id = :userId', { userId })
      .andWhere('token.created_at > :since', {
        since: new Date(now - PASSWORD_RESET.USER_WINDOW_MS),
      })
      .setLock('pessimistic_write')
      .getMany();
    if (recentForUser.length >= PASSWORD_RESET.USER_MAX_REQUESTS) {
      this.logger.warn(`Password reset user limit hit for userId=${userId}`);
      return null;
    }

    if (ipAddress) {
      const recentFromIp = await manager
        .createQueryBuilder(PasswordResetToken, 'token')
        .select('token.id')
        .where('token.ip_address = :ipAddress', { ipAddress })
        .andWhere('token.created_at > :since', {
          since: new Date(now - PASSWORD_RESET.IP_WINDOW_MS),
        })
        .getMany();
      if (recentFromIp.length >= PASSWORD_RESET.IP_MAX_REQUESTS) {
        this.logger.warn(
          `Password reset IP limit hit (userId=${userId}, ${recentFromIp.length} links from one IP in the last hour)`,
        );
        return null;
      }
    }

    const isResetLink = kind === ResetRequestKind.RESET_LINK;
    if (isResetLink) await this.replaceOutstandingTokens(manager, userId);

    const plainToken = crypto.randomBytes(32).toString('hex');
    const tokenRecord = manager.create(PasswordResetToken, {
      user_id: userId,
      token_hash: hashResetToken(plainToken),
      expires_at: new Date(
        isResetLink ? now + PASSWORD_RESET.TOKEN_EXPIRY_MS : now,
      ),
      replaced_at: isResetLink ? null : new Date(now),
      ip_address: ipAddress ?? null,
    });
    await manager.save(PasswordResetToken, tokenRecord);
    return plainToken;
  }

  /** Best-effort: a failure is logged, the response stays the same. */
  private async sendGoogleSignInReminder(
    user: Pick<User, 'id' | 'email' | 'full_name'>,
    frontendUrl: string,
  ): Promise<void> {
    try {
      await this.brevoService.sendRawEmail({
        to: [
          { email: user.email, name: displayNameOrUndefined(user.full_name) },
        ],
        subject: GOOGLE_SIGN_IN_REMINDER.SUBJECT,
        htmlContent: buildGoogleSignInReminderHtml(
          user.full_name,
          `${frontendUrl}${GOOGLE_SIGN_IN_REMINDER.SIGN_IN_PATH}`,
        ),
      });
      this.logger.log(`Google sign-in reminder sent for userId=${user.id}`);
    } catch (err) {
      this.logger.error(
        `Failed to send Google sign-in reminder for userId=${user.id}`,
        (err as Error).message,
      );
    }
  }

  /** Retires every still-usable link of the user, so only the newest works. */
  private async replaceOutstandingTokens(
    manager: EntityManager,
    userId: string,
  ): Promise<void> {
    const outstanding = await manager
      .createQueryBuilder(PasswordResetToken, 'token')
      .where('token.user_id = :userId', { userId })
      .andWhere('token.used_at IS NULL')
      .andWhere('token.replaced_at IS NULL')
      .andWhere('token.expires_at > :now', { now: new Date() })
      .setLock('pessimistic_write')
      .getMany();
    if (outstanding.length === 0) return;

    const replacedAt = new Date();
    outstanding.forEach((token) => (token.replaced_at = replacedAt));
    await manager.save(PasswordResetToken, outstanding);
  }

  async validateResetToken(
    plainToken: string,
  ): Promise<{ valid: boolean; emailHint?: string; reason?: string }> {
    const tokenHash = hashResetToken(plainToken);

    const tokenRecord = await this.resetTokenRepository.findOne({
      where: { token_hash: tokenHash },
      relations: ['user'],
    });

    if (!tokenRecord) return { valid: false, reason: 'not_found' };
    if (tokenRecord.used_at) return { valid: false, reason: 'used' };
    if (tokenRecord.replaced_at) return { valid: false, reason: 'replaced' };
    if (new Date() > tokenRecord.expires_at)
      return { valid: false, reason: 'expired' };

    const [localPart, domain] = tokenRecord.user.email.split('@');
    const emailHint = `${localPart[0]}***@${domain}`;

    return { valid: true, emailHint };
  }

  async resetPassword(plainToken: string, newPassword: string): Promise<void> {
    const tokenHash = hashResetToken(plainToken);

    // Fast pre-check: avoid entering a transaction for clearly invalid tokens
    const preCheck = await this.resetTokenRepository.findOne({
      where: { token_hash: tokenHash },
    });
    if (!preCheck) {
      throw new BadRequestException(
        'Password reset link is invalid or has expired.',
        ERROR_CODES.INVALID_RESET_TOKEN,
      );
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Variables to carry data out of the transaction for post-commit work
    let confirmedUserId: string = '';
    let confirmedUser: User = null!;

    await this.resetTokenRepository.manager.transaction(async (manager) => {
      // Re-fetch with exclusive lock to prevent concurrent redemption
      // innerJoinAndSelect required — FOR UPDATE cannot be applied to the nullable side of a LEFT JOIN
      const tokenRecord = await manager
        .createQueryBuilder(PasswordResetToken, 'token')
        .innerJoinAndSelect('token.user', 'user')
        .where('token.token_hash = :hash', { hash: tokenHash })
        .setLock('pessimistic_write')
        .getOne();

      if (
        !tokenRecord ||
        tokenRecord.used_at ||
        tokenRecord.replaced_at ||
        new Date() > tokenRecord.expires_at
      ) {
        throw new BadRequestException(
          'Password reset link is invalid or has expired.',
          ERROR_CODES.INVALID_RESET_TOKEN,
        );
      }

      tokenRecord.used_at = new Date();
      await manager.save(PasswordResetToken, tokenRecord);
      // Tokens issued before this moment stop working (JwtStrategy), so a
      // reset signs out every device, including the one it was made on.
      await manager.update(User, tokenRecord.user_id, {
        password: hashedPassword,
        password_changed_at: tokenRecord.used_at,
      });

      confirmedUserId = tokenRecord.user_id;
      confirmedUser = tokenRecord.user;
    });

    // Send confirmation email after transaction commits (best-effort)
    try {
      await this.brevoService.sendTransactionalEmail({
        to: [
          {
            email: confirmedUser.email,
            name: displayNameOrUndefined(confirmedUser.full_name),
          },
        ],
        templateId: this.passwordChangedTemplateId,
        params: {
          userName: greetingName(confirmedUser.full_name),
          changedAt: new Date().toUTCString(),
        },
      });
    } catch (err) {
      this.logger.warn(
        `Failed to send password-changed confirmation for userId=${confirmedUserId}`,
        (err as Error).message,
      );
    }

    this.logger.log(`Password reset successful for userId=${confirmedUserId}`);
  }
}

function hashResetToken(plainToken: string): string {
  return crypto.createHash('sha256').update(plainToken).digest('hex');
}
