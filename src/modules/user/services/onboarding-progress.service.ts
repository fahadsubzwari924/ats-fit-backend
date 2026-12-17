import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../../database/entities/user.entity';
import { OnboardingStep } from '../../../shared/enums/onboarding-step.enum';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { UserService } from '../user.service';
import { UserMeResponseDto } from '../dtos/user-me-response.dto';
import { resolveOnboardingStepChange } from '../policies/onboarding-step-transition';
import type { OnboardingStepChange } from '../interfaces/onboarding-progress.interface';

/**
 * Records which onboarding screen the user is on, so a user who leaves comes
 * back to the same screen, and marks onboarding complete at "Looks right".
 */
@Injectable()
export class OnboardingProgressService {
  private readonly logger = new Logger(OnboardingProgressService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly userService: UserService,
  ) {}

  /**
   * Move the user to `requested` when the transition rules allow it; a
   * refused or repeated move leaves everything as it is. Always returns the
   * `/users/me` payload with the step actually stored.
   */
  async moveToStep(
    userId: string,
    requested: OnboardingStep,
  ): Promise<UserMeResponseDto> {
    const current = await this.findCurrentStep(userId);
    const change = resolveOnboardingStepChange(current, requested);

    if (change) {
      await this.saveStepChange(userId, current, change);
    } else {
      this.logger.debug(
        `Onboarding step unchanged for user ${userId}: ${current} -> ${requested} not applied`,
      );
    }

    return this.userService.getCurrentUser(userId);
  }

  private async findCurrentStep(userId: string): Promise<OnboardingStep> {
    const user = await this.userRepository.findOne({
      where: { id: userId, is_active: true },
      select: ['id', 'onboarding_step'],
    });
    if (!user) {
      throw new NotFoundException('User not found', ERROR_CODES.USER_NOT_FOUND);
    }
    return user.onboarding_step;
  }

  /**
   * Conditional on the step read before, so two tabs racing can't move the
   * user backwards: the second write finds a different step and does nothing.
   */
  private async saveStepChange(
    userId: string,
    current: OnboardingStep,
    change: OnboardingStepChange,
  ): Promise<void> {
    const completion = change.completesOnboarding
      ? {
          onboarding_completed: true,
          onboarding_completed_at: () =>
            'COALESCE("onboarding_completed_at", now())',
        }
      : {};

    const result = await this.userRepository
      .createQueryBuilder()
      .update(User)
      .set({ onboarding_step: change.step, ...completion })
      .where('id = :userId AND onboarding_step = :current', {
        userId,
        current,
      })
      .execute();

    if (result.affected) {
      this.logger.log(
        `Onboarding step for user ${userId}: ${current} -> ${change.step}${change.completesOnboarding ? ' (completed)' : ''}`,
      );
    }
  }
}
