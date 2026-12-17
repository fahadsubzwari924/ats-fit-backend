import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { TokenPayload } from 'google-auth-library';
import { AuthService } from './auth.service';
import { RegistrationType, User } from '../../database/entities/user.entity';
import { BetaInvite } from '../../database/entities/beta-invite.entity';
import { BaseMapperService } from '../../shared/services/base-mapper.service';
import { UserService } from '../user/user.service';
import { TERMS_VERSION } from '../../shared/constants/terms.constants';
import { SignUpDto } from './dtos/sign-up.dto';

/**
 * O1 (name optional at signup) and O8 / Q10 (terms recorded when the account
 * is created, by email signup or first Google sign-in, never afterwards).
 */
describe('AuthService – name and terms on account creation', () => {
  let service: AuthService;
  let userRepository: {
    findOne: jest.Mock;
    save: jest.Mock;
    create: jest.Mock;
  };

  beforeEach(async () => {
    userRepository = {
      findOne: jest.fn().mockResolvedValue(null),
      save: jest.fn(async (u: User) => ({ id: 'new-id', ...u })),
      create: jest.fn((values: Partial<User>) => ({ ...values })),
    };
    jest
      .spyOn(bcrypt, 'hash')
      .mockImplementation((() => Promise.resolve('hashed')) as never);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useValue: userRepository },
        {
          provide: getRepositoryToken(BetaInvite),
          useValue: { findOne: jest.fn().mockResolvedValue(null) },
        },
        {
          provide: UserService,
          useValue: { getCurrentUser: jest.fn().mockResolvedValue({}) },
        },
        { provide: JwtService, useValue: { signAsync: jest.fn() } },
        {
          provide: BaseMapperService,
          useValue: {
            toEntity: jest.fn((_cls, dto, overrides) => ({
              ...dto,
              ...overrides,
            })),
          },
        },
      ],
    }).compile();
    service = module.get(AuthService);
  });

  afterEach(() => jest.restoreAllMocks());

  const savedUser = (): User => userRepository.save.mock.calls[0][0];

  describe('email signup', () => {
    it('creates an account without a name (full_name NULL)', async () => {
      await service.signUp({
        email: 'new@x.com',
        password: 'password123',
      } as SignUpDto);

      expect(savedUser().full_name).toBeNull();
      expect(savedUser().email).toBe('new@x.com');
    });

    it('keeps the name when one is given', async () => {
      await service.signUp({
        email: 'new@x.com',
        password: 'password123',
        full_name: 'Sara Khan',
      });

      expect(savedUser().full_name).toBe('Sara Khan');
    });

    it('records the current terms version and acceptance time', async () => {
      const before = Date.now();
      await service.signUp({ email: 'new@x.com', password: 'password123' });

      expect(savedUser().terms_version).toBe(TERMS_VERSION);
      expect(savedUser().terms_accepted_at).toBeInstanceOf(Date);
      expect(savedUser().terms_accepted_at.getTime()).toBeGreaterThanOrEqual(
        before,
      );
    });
  });

  describe('Google sign-in', () => {
    const payload = {
      email: 'g@x.com',
      name: 'Google Name',
      given_name: 'Google',
    } as TokenPayload;

    it('first sign-in creates the account with the Google name and records terms', async () => {
      await service.googleAuth(payload);

      expect(userRepository.create).toHaveBeenCalledTimes(1);
      expect(savedUser().full_name).toBe('Google Name');
      expect(savedUser().registration_type).toBe(RegistrationType.GOOGLE);
      expect(savedUser().terms_version).toBe(TERMS_VERSION);
      expect(savedUser().terms_accepted_at).toBeInstanceOf(Date);
    });

    it('later sign-ins never write terms (an older acceptance is kept)', async () => {
      const acceptedAt = new Date('2026-01-01T00:00:00Z');
      userRepository.findOne.mockResolvedValue({
        id: 'existing',
        email: 'g@x.com',
        full_name: 'Google Name',
        registration_type: RegistrationType.GOOGLE,
        oauth_provider_data: { sub: '1' },
        is_active: true,
        terms_accepted_at: acceptedAt,
        terms_version: '2026-01-01',
      });

      await service.googleAuth(payload);

      expect(userRepository.create).not.toHaveBeenCalled();
      expect(userRepository.save).not.toHaveBeenCalled();
    });
  });
});
