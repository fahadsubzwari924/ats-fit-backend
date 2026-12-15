import { Test, TestingModule } from '@nestjs/testing';
import { FindOperator } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import { UserService } from '../user.service';
import { User, UserPlan } from '../../../database/entities/user.entity';
import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import { RateLimitService } from '../../rate-limit/rate-limit.service';
import { BetaEntitlementService } from '../../beta-access/services/beta-entitlement.service';

const mockUserRepository = () => ({
  findOne: jest.fn(),
  update: jest.fn(),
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
        { provide: BetaEntitlementService, useValue: {} },
      ],
    }).compile();

    service = module.get<UserService>(UserService);
    userRepository = module.get(getRepositoryToken(User));
    rateLimitService = module.get(RateLimitService);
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
});
