import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { PasswordResetService } from './password-reset.service';
import { RegistrationType, User } from '../../../database/entities/user.entity';
import { PasswordResetToken } from '../../../database/entities/password-reset-token.entity';
import { BrevoService } from '../../../shared/modules/external/services/brevo.service';

/** O1: names are optional, so the reset email must never say "Hi null". */
describe('PasswordResetService – greeting name', () => {
  let service: PasswordResetService;
  let sendTransactionalEmail: jest.Mock;
  let storedUser: User;

  const fakeManager = {
    createQueryBuilder: jest.fn(() => ({
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      setLock: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    })),
    delete: jest.fn(),
    create: jest.fn((_entity: unknown, values: object) => values),
    save: jest.fn(),
  };

  beforeEach(async () => {
    sendTransactionalEmail = jest.fn().mockResolvedValue({ messageId: 'm' });
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PasswordResetService,
        {
          provide: getRepositoryToken(User),
          useValue: { findOne: jest.fn(async () => storedUser) },
        },
        {
          provide: getRepositoryToken(PasswordResetToken),
          useValue: {
            manager: {
              transaction: jest.fn(
                async (work: (m: typeof fakeManager) => Promise<void>) =>
                  work(fakeManager),
              ),
            },
          },
        },
        { provide: BrevoService, useValue: { sendTransactionalEmail } },
        { provide: ConfigService, useValue: { get: jest.fn(() => 1) } },
      ],
    }).compile();
    service = module.get(PasswordResetService);
  });

  const sentEmail = () => sendTransactionalEmail.mock.calls[0][0];

  it.each([null, '', '   '])(
    'greets a user whose name is %p as "there"',
    async (fullName) => {
      storedUser = {
        id: 'u1',
        email: 'noname@x.com',
        full_name: fullName,
        registration_type: RegistrationType.GENERAL,
      } as User;

      await service.requestPasswordReset('noname@x.com');

      expect(sentEmail().params.userName).toBe('there');
      expect(sentEmail().to).toEqual([
        { email: 'noname@x.com', name: undefined },
      ]);
    },
  );

  it('greets a named user by name', async () => {
    storedUser = {
      id: 'u2',
      email: 'sara@x.com',
      full_name: 'Sara',
      registration_type: RegistrationType.GENERAL,
    } as User;

    await service.requestPasswordReset('sara@x.com');

    expect(sentEmail().params.userName).toBe('Sara');
    expect(sentEmail().to).toEqual([{ email: 'sara@x.com', name: 'Sara' }]);
  });
});
