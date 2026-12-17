import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, Repository } from 'typeorm';
import { User, UserType, UserPlan } from '../../database/entities/user.entity';
import { UserSubscription } from '../../database/entities/user-subscription.entity';
import { UserContext } from '../auth/types/user-context.type';
import { RateLimitService } from '../rate-limit/rate-limit.service';
import { resolveRenewsOn } from '../subscription/utils/subscription-overview.mapper';
import {
  CANCELLING_STATUS,
  OPEN_ENDED_PAID_STATUSES,
} from '../../shared/constants/subscription-access.constants';
import { IFeatureUsage } from '../../shared/interfaces';
import { NotFoundException } from '../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../shared/constants/error-codes';
import { UserMeResponseDto } from './dtos/user-me-response.dto';
import { BetaEntitlementService } from '../beta-access/services/beta-entitlement.service';
import { matchesEmailIgnoringCase } from '../../shared/utils/email-normalize.util';
import { AccountPlanSummaryService } from './services/account-plan-summary.service';
import { toUploadedResumeSummary } from './mappers/uploaded-resume.mapper';

export interface IUserContext {
  userId?: string;
  userType: UserType;
  plan: string;
  ipAddress: string;
  userAgent: string;
}

@Injectable()
export class UserService {
  private readonly logger = new Logger(UserService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(UserSubscription)
    private readonly userSubscriptionRepository: Repository<UserSubscription>,
    private readonly rateLimitService: RateLimitService,
    private readonly betaEntitlementService: BetaEntitlementService,
    private readonly accountPlanSummaryService: AccountPlanSummaryService,
  ) {}

  /**
   * Get user context for authenticated users.
   * Beta users with an active `beta_access_until` are treated as PREMIUM:
   * both `isPremium` and `plan` reflect premium status for guard and
   * rate-limit checks, while the stored `user.plan` column is unchanged.
   */
  async getAuthenticatedUserContext(userId: string): Promise<UserContext> {
    const user = await this.userRepository.findOne({
      where: { id: userId, is_active: true },
    });

    if (!user) {
      throw new NotFoundException('User not found', ERROR_CODES.USER_NOT_FOUND);
    }

    const effectivePlan = this.resolveEffectivePlan(user);
    const isPremium = effectivePlan === UserPlan.PREMIUM;

    return {
      userId: user.id,
      userType: UserType.REGISTERED,
      plan: effectivePlan,
      isPremium,
      ipAddress: user.ip_address || '',
      userAgent: user.user_agent || '',
    };
  }

  /**
   * Update user's IP address and user agent
   */
  async updateUserSessionInfo(
    userId: string,
    ipAddress: string,
    userAgent: string,
  ): Promise<void> {
    await this.userRepository.update(userId, {
      ip_address: ipAddress,
      user_agent: userAgent,
    });
  }

  /**
   * Get user by ID
   */
  async getUserById(userId: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { id: userId, is_active: true },
    });
  }

  /**
   * Get user by email
   */
  async getUserByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { email: matchesEmailIgnoringCase(email), is_active: true },
    });
  }

  /**
   * Get feature usage for a user by user ID.
   * Delegates to `getFeatureUsageForUser` which resolves the correct billing
   * period (subscription-based for premium, calendar-month for freemium).
   *
   * @param userId User ID
   * @returns Formatted feature usage array
   */
  async getUserFeatureUsage(userId: string): Promise<Array<IFeatureUsage>> {
    const user = await this.getUserById(userId);
    if (!user) {
      throw new NotFoundException('User not found', ERROR_CODES.USER_NOT_FOUND);
    }

    return this.getFeatureUsageForUser(user);
  }

  /**
   * Upgrade user to premium plan when subscription payment succeeds.
   * Also starts this UTC month's credits over (the old usage rows are kept
   * as history, marked `reset_at`), so Pro starts with zero usage.
   */
  async upgradeToPremium(userId: string): Promise<void> {
    await this.userRepository.update(userId, { plan: UserPlan.PREMIUM });
    await this.rateLimitService.resetUsageForUser(userId);
    this.logger.log(`User ${userId} upgraded to PREMIUM plan, usage reset`);
  }

  /**
   * Downgrade user to freemium when subscription is cancelled or expired.
   */
  async downgradeToFreemium(userId: string): Promise<void> {
    await this.userRepository.update(userId, { plan: UserPlan.FREEMIUM });
    this.logger.log(`User ${userId} downgraded to FREEMIUM plan`);
  }

  /**
   * Get current authenticated user profile with feature usage and uploaded resumes.
   */
  async getCurrentUser(userId: string): Promise<UserMeResponseDto> {
    const user = await this.userRepository.findOne({
      where: { id: userId, is_active: true },
      relations: ['uploadedResumes'],
    });

    if (!user) {
      throw new NotFoundException('User not found', ERROR_CODES.USER_NOT_FOUND);
    }

    const effectivePlan = this.resolveEffectivePlan(user);
    const featureUsage = await this.getFeatureUsageForUser(user);
    const accountPlan = await this.accountPlanSummaryService.summarize(
      user,
      featureUsage,
    );

    // Only the active resume is user-facing; archived (replaced) resumes
    // are kept for restore-on-failure but must not appear in `uploadedResumes`.
    const activeResumes = (user.uploadedResumes ?? [])
      .filter((r) => r.isActive)
      .map(toUploadedResumeSummary);

    return {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      plan: effectivePlan,
      isPremium: effectivePlan === UserPlan.PREMIUM,
      user_type: user.user_type,
      is_active: user.is_active,
      onboarding_completed: user.onboarding_completed,
      onboardingStep: user.onboarding_step,
      termsAcceptedAt: user.terms_accepted_at,
      termsVersion: user.terms_version,
      created_at: user.created_at,
      updated_at: user.updated_at,
      featureUsage,
      uploadedResumes: activeResumes,
      ...accountPlan,
    };
  }

  /**
   * Resolve the effective plan for a user, treating active beta users as PREMIUM.
   * The `user.plan` column itself is unchanged; this is a runtime override
   * for entitlement checks during the beta access window.
   */
  private resolveEffectivePlan(user: User): UserPlan {
    if (user.plan === UserPlan.PREMIUM) return UserPlan.PREMIUM;
    return this.betaEntitlementService.hasActiveBetaAccessFor(user)
      ? UserPlan.PREMIUM
      : user.plan;
  }

  /**
   * Get feature usage for a user entity - Internal reusable method.
   *
   * Credits reset on the 1st of next month (UTC) on every plan; the paid
   * subscription's renewal date is returned separately as `renewsOn`.
   *
   * @param user User entity
   * @returns Formatted feature usage array
   */
  async getFeatureUsageForUser(user: User): Promise<Array<IFeatureUsage>> {
    const effectivePlan = this.resolveEffectivePlan(user);

    const userContext: UserContext = {
      userId: user.id,
      userType: user.user_type,
      plan: effectivePlan,
      ipAddress: user.ip_address || '127.0.0.1',
      userAgent: user.user_agent || 'UserService',
    };

    const renewsOn = await this.findRenewalDate(user.id);

    return this.rateLimitService.getFormattedFeatureUsage(
      userContext,
      renewsOn,
    );
  }

  /**
   * The paid subscription's renewal date, the same value as `renewsOn` on
   * GET /subscriptions/me: that endpoint shows the newest subscription with
   * paid access and gives a renewal date only when it is active. Null
   * otherwise (Free, beta, cancelling, past due).
   */
  private async findRenewalDate(userId: string): Promise<Date | null> {
    const now = new Date();
    const newestPaid = await this.userSubscriptionRepository.findOne({
      where: [
        { user_id: userId, status: In([...OPEN_ENDED_PAID_STATUSES]) },
        {
          user_id: userId,
          status: CANCELLING_STATUS,
          ends_at: MoreThan(now),
        },
      ],
      order: { created_at: 'DESC' },
    });
    return resolveRenewsOn(newestPaid ?? null, now);
  }
}
