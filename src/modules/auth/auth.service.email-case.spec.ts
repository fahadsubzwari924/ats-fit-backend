import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { FindOperator } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { RegistrationType, User } from '../../database/entities/user.entity';
import { BetaInvite } from '../../database/entities/beta-invite.entity';
import { BaseMapperService } from '../../shared/services/base-mapper.service';
import { UserService } from '../user/user.service';

/**
 * Regression tests for item 0.2: email addresses are case-insensitive.
 * The fake repository mimics Postgres: `email = :x` is case-sensitive,
 * `LOWER(email) = :x` is not.
 */
const LEGACY_EMAIL = 'Alex@x.com';

const matchesStoredEmail = (stored: string, condition: unknown): boolean => {
  if (condition instanceof FindOperator) {
    const params = condition.objectLiteralParameters ?? {};
    const sql = condition.getSql?.('col');
    return (
      sql === 'LOWER(col) = :normalizedEmail' &&
      stored.toLowerCase() === params.normalizedEmail
    );
  }
  return stored === condition;
};

const buildStoredUser = (overrides: Partial<User> = {}): User =>
  ({
    id: 'legacy-user-id',
    email: LEGACY_EMAIL,
    password: 'hashed-password',
    registration_type: RegistrationType.GENERAL,
    oauth_provider_data: { sub: 'google-sub' },
    is_active: true,
    ...overrides,
  }) as User;

const createFakeUserRepository = (stored: User[]) => {
  const findOne = jest.fn(async ({ where }: { where: { email: unknown } }) => {
    return stored.find((u) => matchesStoredEmail(u.email, where.email)) ?? null;
  });

  const createQueryBuilder = jest.fn(() => {
    let match: User | null = null;
    const qb = {
      select: jest.fn().mockReturnThis(),
      where: jest.fn((sql: string, params: { email: string }) => {
        const isCaseInsensitive = sql.includes('LOWER(user.email) = :email');
        match =
          stored.find((u) =>
            isCaseInsensitive
              ? u.email.toLowerCase() === params.email
              : u.email === params.email,
          ) ?? null;
        return qb;
      }),
      getOne: jest.fn(async () => match),
    };
    return qb;
  });

  return {
    findOne,
    createQueryBuilder,
    save: jest.fn(async (u: User) => ({ ...u, id: u.id ?? 'new-user-id' })),
    create: jest.fn((u: Partial<User>) => ({ ...u }) as User),
  };
};

describe('AuthService – email case-insensitivity', () => {
  let service: AuthService;
  let userRepository: ReturnType<typeof createFakeUserRepository>;

  const buildService = async (stored: User[]): Promise<void> => {
    userRepository = createFakeUserRepository(stored);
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
          useValue: {
            getCurrentUser: jest.fn(async (id: string) => ({ id })),
          },
        },
        {
          provide: JwtService,
          useValue: { signAsync: jest.fn().mockResolvedValue('jwt') },
        },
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
  };

  beforeEach(() => {
    jest
      .spyOn(bcrypt, 'hash')
      .mockImplementation((() => Promise.resolve('hashed-pw')) as never);
    jest
      .spyOn(bcrypt, 'compare')
      .mockImplementation((() => Promise.resolve(true)) as never);
  });

  afterEach(() => jest.restoreAllMocks());

  it('stores a new sign-up email trimmed and lower-cased', async () => {
    await buildService([]);

    await service.signUp({
      email: ' Alex@X.com ',
      full_name: 'Alex',
      password: 'password123',
    });

    expect(userRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'alex@x.com' }),
    );
  });

  it('refuses a sign-up whose email differs only by case', async () => {
    await buildService([buildStoredUser()]);

    await expect(
      service.signUp({
        email: 'alex@X.COM',
        full_name: 'Alex',
        password: 'password123',
      }),
    ).rejects.toThrow('Email already exists');
    expect(userRepository.save).not.toHaveBeenCalled();
  });

  it.each(['alex@x.com', 'ALEX@x.com'])(
    'signs in a legacy mixed-case user as %s',
    async (typed) => {
      await buildService([buildStoredUser()]);

      const response = await service.signIn({
        email: typed,
        password: 'password123',
      });

      expect(response.user.id).toBe('legacy-user-id');
    },
  );

  it('matches a legacy mixed-case Google user instead of creating a new one', async () => {
    await buildService([
      buildStoredUser({ registration_type: RegistrationType.GOOGLE }),
    ]);

    const response = await service.googleAuth({
      email: 'alex@x.com',
      name: 'Alex',
    } as never);

    expect(response.user.id).toBe('legacy-user-id');
    expect(userRepository.save).not.toHaveBeenCalled();
  });

  it('creates a new Google user with a lower-cased email', async () => {
    await buildService([]);

    await service.googleAuth({ email: 'New@Gmail.com', name: 'New' } as never);

    expect(userRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'new@gmail.com' }),
    );
  });
});
