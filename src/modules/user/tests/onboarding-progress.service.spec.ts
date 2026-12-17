import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from '../../../database/entities/user.entity';
import { OnboardingStep } from '../../../shared/enums/onboarding-step.enum';
import { UserService } from '../user.service';
import { OnboardingProgressService } from '../services/onboarding-progress.service';

describe('OnboardingProgressService', () => {
  let service: OnboardingProgressService;
  let findOne: jest.Mock;
  let set: jest.Mock;
  let where: jest.Mock;
  let getCurrentUser: jest.Mock;

  beforeEach(async () => {
    findOne = jest.fn();
    set = jest.fn().mockReturnThis();
    where = jest.fn().mockReturnThis();
    const queryBuilder = {
      update: jest.fn().mockReturnThis(),
      set,
      where,
      execute: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    getCurrentUser = jest.fn().mockResolvedValue({ id: 'u1' });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OnboardingProgressService,
        {
          provide: getRepositoryToken(User),
          useValue: { findOne, createQueryBuilder: () => queryBuilder },
        },
        { provide: UserService, useValue: { getCurrentUser } },
      ],
    }).compile();
    service = module.get(OnboardingProgressService);
  });

  const storedStep = (step: OnboardingStep) =>
    findOne.mockResolvedValue({ id: 'u1', onboarding_step: step });

  it('saves a forward move inside Setup without completing onboarding', async () => {
    storedStep(OnboardingStep.UPLOAD);

    await service.moveToStep('u1', OnboardingStep.READING);

    expect(set).toHaveBeenCalledWith({
      onboarding_step: OnboardingStep.READING,
    });
    expect(where).toHaveBeenCalledWith(
      'id = :userId AND onboarding_step = :current',
      { userId: 'u1', current: OnboardingStep.UPLOAD },
    );
  });

  it('completes onboarding at "Looks right" and keeps the first completion time', async () => {
    storedStep(OnboardingStep.REVIEW);

    const me = await service.moveToStep('u1', OnboardingStep.NUMBERS);

    const values = set.mock.calls[0][0];
    expect(values.onboarding_step).toBe(OnboardingStep.NUMBERS);
    expect(values.onboarding_completed).toBe(true);
    expect(values.onboarding_completed_at()).toBe(
      'COALESCE("onboarding_completed_at", now())',
    );
    expect(me).toEqual({ id: 'u1' });
  });

  it('ignores a move back once onboarding is completed', async () => {
    storedStep(OnboardingStep.DONE);

    await service.moveToStep('u1', OnboardingStep.REVIEW);

    expect(set).not.toHaveBeenCalled();
    expect(getCurrentUser).toHaveBeenCalledWith('u1');
  });

  it('throws when the user does not exist', async () => {
    findOne.mockResolvedValue(null);

    await expect(
      service.moveToStep('missing', OnboardingStep.READING),
    ).rejects.toThrow('User not found');
  });
});
