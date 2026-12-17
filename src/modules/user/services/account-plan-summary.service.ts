import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, Repository } from 'typeorm';
import { RegistrationType, User } from '../../../database/entities/user.entity';
import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import { FeatureType } from '../../../database/entities/usage-tracking.entity';
import { IFeatureUsage } from '../../../shared/interfaces';
import {
  CANCELLING_STATUS,
  OPEN_ENDED_PAID_STATUSES,
} from '../../../shared/constants/subscription-access.constants';
import { FEATURE_LABELS } from '../../../shared/constants/feature-labels.constants';
import { resolvePlanSource } from '../../../shared/utils/plan-source.util';
import { nextCreditsResetDate } from '../../../shared/utils/credits-reset.util';
import { SignInMethod } from '../enums/sign-in-method.enum';
import {
  AccountPlanSummary,
  FeatureCredit,
} from '../interfaces/account-plan.interface';

/**
 * Builds the sign-in method, plan source and labelled credits that
 * `GET /users/me` returns next to the existing profile fields.
 */
@Injectable()
export class AccountPlanSummaryService {
  constructor(
    @InjectRepository(UserSubscription)
    private readonly userSubscriptionRepository: Repository<UserSubscription>,
  ) {}

  async summarize(
    user: User,
    featureUsage: IFeatureUsage[],
    now: Date = new Date(),
  ): Promise<AccountPlanSummary> {
    const hasAnySubscription = await this.userSubscriptionRepository.existsBy({
      user_id: user.id,
    });
    const hasPaidSubscription =
      hasAnySubscription && (await this.hasPaidSubscription(user.id, now));
    const { planSource, betaEndsOn } = resolvePlanSource(
      user,
      { hasPaidSubscription, hasAnySubscription },
      now,
    );

    return {
      signInMethod: toSignInMethod(user.registration_type),
      planSource,
      betaEndsOn,
      creditsResetOn: nextCreditsResetDate(now),
      credits: featureUsage.map(toFeatureCredit),
    };
  }

  /** Same rule as `hasPaidAccess`: a cancelling row counts only until ends_at. */
  private hasPaidSubscription(userId: string, now: Date): Promise<boolean> {
    return this.userSubscriptionRepository.exists({
      where: [
        { user_id: userId, status: In([...OPEN_ENDED_PAID_STATUSES]) },
        { user_id: userId, status: CANCELLING_STATUS, ends_at: MoreThan(now) },
      ],
    });
  }
}

function toSignInMethod(registrationType: RegistrationType): SignInMethod {
  return registrationType === RegistrationType.GOOGLE
    ? SignInMethod.GOOGLE
    : SignInMethod.PASSWORD;
}

function toFeatureCredit(usage: IFeatureUsage): FeatureCredit {
  const limit = Number.isFinite(usage.allowed) ? usage.allowed : null;
  return {
    feature: usage.feature,
    label: FEATURE_LABELS[usage.feature as FeatureType] ?? usage.feature,
    used: usage.used,
    limit,
    remaining: limit === null ? null : usage.remaining,
  };
}
