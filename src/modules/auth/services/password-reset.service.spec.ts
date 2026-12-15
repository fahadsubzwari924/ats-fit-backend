import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { FindOperator } from 'typeorm';
import { PasswordResetService } from './password-reset.service';
import { RegistrationType, User } from '../../../database/entities/user.entity';
import { PasswordResetToken } from '../../../database/entities/password-reset-token.entity';
import { BrevoService } from '../../../shared/modules/external/services/brevo.service';

/**
 * Regression test for item 0.2: a user stored as `Alex@x.com` (legacy,
 * mixed-case) must be found when they request a reset as `alex@x.com`.
 * The fake mimics Postgres: `email = :x` is case-sensitive.
 */
const legacyUser = {
  id: 'legacy-user-id',
  email: 'Alex@x.com',
  full_name: 'Alex',
  registration_type: RegistrationType.GENERAL,
} as User;

const matchesStoredEmail = (stored: string, condition: unknown): boolean => {
  if (condition instanceof FindOperator) {
    const params = condition.objectLiteralParameters ?? {};
    return (
      condition.getSql?.('col') === 'LOWER(col) = :normalizedEmail' &&
      stored.toLowerCase() === params.normalizedEmail
    );
  }
  return stored === condition;
};

describe('PasswordResetService – email case-insensitivity', () => {
  let service: PasswordResetService;
  let transaction: jest.Mock;

  beforeEach(async () => {
    transaction = jest.fn().mockResolvedValue(undefined);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PasswordResetService,
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: jest.fn(
              async ({ where }: { where: { email: unknown } }) =>
                matchesStoredEmail(legacyUser.email, where.email)
                  ? legacyUser
                  : null,
            ),
          },
        },
        {
          provide: getRepositoryToken(PasswordResetToken),
          useValue: { manager: { transaction } },
        },
        { provide: BrevoService, useValue: { sendTemplateEmail: jest.fn() } },
        { provide: ConfigService, useValue: { get: jest.fn(() => 1) } },
      ],
    }).compile();
    service = module.get(PasswordResetService);
  });

  it('finds a legacy mixed-case user from a lower-case request', async () => {
    await service.requestPasswordReset('alex@x.com');

    expect(transaction).toHaveBeenCalled();
  });

  it('stays silent for an unknown email', async () => {
    await service.requestPasswordReset('nobody@x.com');

    expect(transaction).not.toHaveBeenCalled();
  });
});
