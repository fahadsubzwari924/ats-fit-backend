import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../../database/entities/user.entity';
import { MAX_NAME_FROM_RESUME_LENGTH } from '../constants/resume-reading.constants';

/**
 * Gives an account without a name the name read from its resume (O1).
 * A name the user typed or got from Google is never overwritten: the update
 * only matches a NULL or blank `full_name`, in one statement.
 */
@Injectable()
export class ResumeOwnerNameService {
  private readonly logger = new Logger(ResumeOwnerNameService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  /** Returns true when the name was filled. */
  async fillMissingName(
    userId: string,
    nameOnResume: string | null | undefined,
  ): Promise<boolean> {
    const name = (nameOnResume ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_NAME_FROM_RESUME_LENGTH);
    if (!userId || !name) return false;

    const outcome = await this.userRepository
      .createQueryBuilder()
      .update(User)
      .set({ full_name: name })
      .where('id = :userId', { userId })
      .andWhere("(full_name IS NULL OR btrim(full_name) = '')")
      .execute();

    const isFilled = (outcome.affected ?? 0) > 0;
    if (isFilled) this.logger.log(`Filled name from resume for user ${userId}`);
    return isFilled;
  }
}
