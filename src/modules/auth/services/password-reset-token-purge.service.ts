import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { LessThan, Repository } from 'typeorm';
import { PasswordResetToken } from '../../../database/entities/password-reset-token.entity';
import {
  PASSWORD_RESET,
  PASSWORD_RESET_TOKEN_PURGE_JOB_NAME,
} from '../constants/password-reset.constants';

/**
 * Deletes reset tokens a day after they expire. Used and replaced tokens are
 * kept until then because the per-user and per-IP limits count them.
 *
 * The API runs a single replica (see ArchivePurgeService); the delete is
 * idempotent anyway, so a second instance running it does no harm.
 */
@Injectable()
export class PasswordResetTokenPurgeService {
  private readonly logger = new Logger(PasswordResetTokenPurgeService.name);

  constructor(
    @InjectRepository(PasswordResetToken)
    private readonly resetTokenRepository: Repository<PasswordResetToken>,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_4AM, {
    name: PASSWORD_RESET_TOKEN_PURGE_JOB_NAME,
  })
  async purgeExpiredTokens(): Promise<number> {
    const cutoff = new Date(Date.now() - PASSWORD_RESET.PURGE_AFTER_EXPIRY_MS);
    const { affected } = await this.resetTokenRepository.delete({
      expires_at: LessThan(cutoff),
    });
    const purged = affected ?? 0;
    if (purged > 0) {
      this.logger.log(`Purged ${purged} expired password reset tokens.`);
    }
    return purged;
  }
}
