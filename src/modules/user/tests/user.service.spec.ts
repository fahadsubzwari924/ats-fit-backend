import { Test, TestingModule } from '@nestjs/testing';
import { FindOperator } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import { UserService } from '../user.service';
import { User, UserPlan } from '../../../database/entities/user.entity';
import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import { RateLimitService } from '../../rate-limit/rate-limit.service';
import { BetaEntitlementService } from '../../beta-access/services/beta-entitlement.service';
import { AccountPlanSummaryService } from '../services/account-plan-summary.service';
import { OnboardingStep } from '../../../shared/enums/onboarding-step.enum';

const mockOnboardingUpdate = {
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  execute: jest.fn().mockResolvedValue({ affected: 1 }),
};

const mockUserRepository = () => ({
  findOne: jest.fn(),
  update: jest.fn(),
  createQueryBuilder: jest.fn(() => mockOnboardingUpdate),
});

const mockUserSubscriptionRepository = () => ({
  findOne: jest.fn(),
});

const mockRateLimitService = () => ({
  getFormattedFeatureUsage: jest.fn(),
  resetUsageForUser: jest.fn().mockResolvedValue(undefined),
});

describe('UserService', () => {
  let service: UserService;
  let userRepository: ReturnType<typeof mockUserRepository>;
  let rateLimitService: ReturnType<typeof mockRateLimitService>;
  let accountPlanSummaryService: { summarize: jest.Mock };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        {
          provide: getRepositoryToken(User),
          useFactory: mockUserRepository,
        },
        {
          provide: getRepositoryToken(UserSubscription),
          useFactory: mockUserSubscriptionRepository,
        },
        {
          provide: RateLimitService,
          useFactory: mockRateLimitService,
        },
        {
          provide: BetaEntitlementService,
          useValue: {
            hasActiveBetaAccessFor: jest.fn().mockReturnValue(false),
          },
        },
        {
          provide: AccountPlanSummaryService,
          useValue: { summarize: jest.fn() },
        },
      ],
    }).compile();

    service = module.get<UserService>(UserService);
    userRepository = module.get(getRepositoryToken(User));
    rateLimitService = module.get(RateLimitService);
    accountPlanSummaryService = module.get(AccountPlanSummaryService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('upgradeToPremium', () => {
    it('should update user plan to PREMIUM', async () => {
      userRepository.update.mockResolvedValue({ affected: 1 });

      await service.upgradeToPremium('user-uuid-123');

      expect(userRepository.update).toHaveBeenCalledWith('user-uuid-123', {
        plan: UserPlan.PREMIUM,
      });
    });

    it('should call update exactly once', async () => {
      userRepository.update.mockResolvedValue({ affected: 1 });

      await service.upgradeToPremium('user-uuid-123');

      expect(userRepository.update).toHaveBeenCalledTimes(1);
    });

    it('should reset usage for the user after upgrading', async () => {
      userRepository.update.mockResolvedValue({ affected: 1 });

      await service.upgradeToPremium('user-uuid-123');

      expect(rateLimitService.resetUsageForUser).toHaveBeenCalledWith(
        'user-uuid-123',
      );
      expect(rateLimitService.resetUsageForUser).toHaveBeenCalledTimes(1);
    });
  });

  describe('downgradeToFreemium', () => {
    it('should update user plan to FREEMIUM', async () => {
      userRepository.update.mockResolvedValue({ affected: 1 });

      await service.downgradeToFreemium('user-uuid-123');

      expect(userRepository.update).toHaveBeenCalledWith('user-uuid-123', {
        plan: UserPlan.FREEMIUM,
      });
    });

    it('should call update exactly once', async () => {
      userRepository.update.mockResolvedValue({ affected: 1 });

      await service.downgradeToFreemium('user-uuid-123');

      expect(userRepository.update).toHaveBeenCalledTimes(1);
    });
  });

  describe('getUserByEmail', () => {
    it('matches the email case-insensitively so legacy mixed-case rows are found', async () => {
      userRepository.findOne.mockResolvedValue(null);

      await service.getUserByEmail(' Alex@X.com ');

      const { where } = userRepository.findOne.mock.calls[0][0];
      expect(where.is_active).toBe(true);
      expect(where.email).toBeInstanceOf(FindOperator);
      expect(where.email.getSql('col')).toBe('LOWER(col) = :normalizedEmail');
      expect(where.email.objectLiteralParameters).toEqual({
        normalizedEmail: 'alex@x.com',
      });
    });
  });

  describe('getCurrentUser', () => {
    it('keeps every existing key and adds the account plan fields', async () => {
      const user = {
        id: 'user-1',
        full_name: 'Sam',
        email: 'sam@x.com',
        plan: UserPlan.FREEMIUM,
        user_type: 'registered',
        is_active: true,
        onboarding_completed: true,
        created_at: new Date(),
        updated_at: new Date(),
        uploadedResumes: [],
      };
      userRepository.findOne.mockResolvedValue(user);
      rateLimitService.getFormattedFeatureUsage.mockResolvedValue([]);
      accountPlanSummaryService.summarize.mockResolvedValue({
        signInMethod: 'password',
        planSource: 'free',
        betaEndsOn: null,
        creditsResetOn: new Date('2027-01-01T00:00:00Z'),
        credits: [],
      });

      const me = await service.getCurrentUser('user-1');

      expect(Object.keys(me).sort()).toEqual(
        [
          'id',
          'full_name',
          'email',
          'plan',
          'isPremium',
          'user_type',
          'is_active',
          'onboarding_completed',
          'onboardingStep',
          'termsAcceptedAt',
          'termsVersion',
          'created_at',
          'updated_at',
          'featureUsage',
          'uploadedResumes',
          'signInMethod',
          'planSource',
          'betaEndsOn',
          'creditsResetOn',
          'credits',
        ].sort(),
      );
      expect(accountPlanSummaryService.summarize).toHaveBeenCalledWith(
        user,
        [],
      );
    });

    it('lists only the active file, without its storage URL', async () => {
      const file = {
        id: 'resume-1',
        fileName: 'cv.pdf',
        fileSize: 1000,
        mimeType: 'application/pdf',
        s3Url: 'https://bucket.s3.us-east-1.amazonaws.com/user-1-cv.pdf',
        isActive: true,
        archivedAt: null,
        createdAt: new Date('2026-12-01T00:00:00Z'),
        updatedAt: new Date('2026-12-01T00:00:00Z'),
      };
      userRepository.findOne.mockResolvedValue({
        id: 'user-1',
        plan: UserPlan.FREEMIUM,
        is_active: true,
        uploadedResumes: [
          file,
          { ...file, id: 'resume-0', isActive: false, archivedAt: new Date() },
        ],
      });
      rateLimitService.getFormattedFeatureUsage.mockResolvedValue([]);
      accountPlanSummaryService.summarize.mockResolvedValue({});

      const me = await service.getCurrentUser('user-1');

      expect(me.uploadedResumes).toEqual([
        {
          id: 'resume-1',
          fileName: 'cv.pdf',
          fileSize: 1000,
          mimeType: 'application/pdf',
          isActive: true,
          createdAt: file.createdAt,
          updatedAt: file.updatedAt,
        },
      ]);
      expect(JSON.stringify(me)).not.toContain('amazonaws');
    });
  });

  describe('markOnboardingComplete (legacy PATCH /users/onboarding/complete)', () => {
    it('marks onboarding done, moves the step to done and keeps the first completion time', async () => {
      jest.spyOn(service, 'getCurrentUser').mockResolvedValue({} as never);

      await service.markOnboardingComplete('user-1');

      const values = mockOnboardingUpdate.set.mock.calls[0][0];
      expect(values.onboarding_completed).toBe(true);
      expect(values.onboarding_step).toBe(OnboardingStep.DONE);
      expect(values.onboarding_completed_at()).toBe(
        'COALESCE("onboarding_completed_at", now())',
      );
      expect(mockOnboardingUpdate.where).toHaveBeenCalledWith('id = :userId', {
        userId: 'user-1',
      });
    });
  });

  describe('getCurrentUser – optional name and onboarding fields', () => {
    it('returns a null name as null and exposes step and terms', async () => {
      const termsAcceptedAt = new Date('2026-12-17T10:00:00Z');
      userRepository.findOne.mockResolvedValue({
        id: 'user-2',
        full_name: null,
        email: 'n@x.com',
        plan: UserPlan.FREEMIUM,
        onboarding_completed: false,
        onboarding_step: OnboardingStep.REVIEW,
        terms_accepted_at: termsAcceptedAt,
        terms_version: '2026-12-17',
        uploadedResumes: [],
      });
      rateLimitService.getFormattedFeatureUsage.mockResolvedValue([]);
      accountPlanSummaryService.summarize.mockResolvedValue({});

      const me = await service.getCurrentUser('user-2');

      expect(me.full_name).toBeNull();
      expect(me.onboardingStep).toBe(OnboardingStep.REVIEW);
      expect(me.termsAcceptedAt).toBe(termsAcceptedAt);
      expect(me.termsVersion).toBe('2026-12-17');
    });
  });
});
