import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from '../../../database/entities/user.entity';
import { OnboardingStep } from '../../../shared/enums/onboarding-step.enum';
import { UserService } from '../user.service';
import { OnboardingProgressService } from '../services/onboarding-progress.service';
import { ResumeFileRepository } from '../repositories/resume-file.repository';
import { ERROR_CODES } from '../../../shared/constants/error-codes';

describe('OnboardingProgressService', () => {
  let service: OnboardingProgressService;
  let findOne: jest.Mock;
  let set: jest.Mock;
  let where: jest.Mock;
  let getCurrentUser: jest.Mock;
  let hasActiveFile: jest.Mock;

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
    hasActiveFile = jest.fn().mockResolvedValue(true);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OnboardingProgressService,
        {
          provide: getRepositoryToken(User),
          useValue: { findOne, createQueryBuilder: () => queryBuilder },
        },
        { provide: UserService, useValue: { getCurrentUser } },
        { provide: ResumeFileRepository, useValue: { hasActiveFile } },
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

  describe('an active resume is required to complete onboarding', () => {
    const expectResumeRequired = async (work: Promise<unknown>) => {
      await expect(work).rejects.toMatchObject({
        status: 409,
        response: {
          errorCode: ERROR_CODES.ONBOARDING_RESUME_REQUIRED,
          message: 'Upload your resume before finishing onboarding.',
        },
      });
      expect(set).not.toHaveBeenCalled();
    };

    it('refuses "Looks right" (review -> numbers) without an active resume', async () => {
      storedStep(OnboardingStep.REVIEW);
      hasActiveFile.mockResolvedValue(false);

      await expectResumeRequired(
        service.moveToStep('u1', OnboardingStep.NUMBERS),
      );
      expect(hasActiveFile).toHaveBeenCalledWith('u1');
    });

    it('refuses the legacy complete endpoint without an active resume', async () => {
      storedStep(OnboardingStep.UPLOAD);
      hasActiveFile.mockResolvedValue(false);

      await expectResumeRequired(service.completeOnboarding('u1'));
    });

    it('still lets Setup go back and forth without a resume', async () => {
      storedStep(OnboardingStep.REVIEW);
      hasActiveFile.mockResolvedValue(false);

      await service.moveToStep('u1', OnboardingStep.UPLOAD);

      expect(hasActiveFile).not.toHaveBeenCalled();
      expect(set).toHaveBeenCalledWith({
        onboarding_step: OnboardingStep.UPLOAD,
      });
    });

    it('does not re-check after onboarding is already completed', async () => {
      storedStep(OnboardingStep.NUMBERS);
      hasActiveFile.mockResolvedValue(false);

      await service.moveToStep('u1', OnboardingStep.READY);

      expect(hasActiveFile).not.toHaveBeenCalled();
      expect(set.mock.calls[0][0].onboarding_step).toBe(OnboardingStep.READY);
    });
  });

  describe('completeOnboarding (legacy PATCH /users/onboarding/complete)', () => {
    it('moves to done, marks onboarding completed and keeps the first completion time', async () => {
      storedStep(OnboardingStep.READING);

      await service.completeOnboarding('u1');

      const values = set.mock.calls[0][0];
      expect(values.onboarding_step).toBe(OnboardingStep.DONE);
      expect(values.onboarding_completed).toBe(true);
      expect(values.onboarding_completed_at()).toBe(
        'COALESCE("onboarding_completed_at", now())',
      );
    });

    it('changes nothing when onboarding is already done', async () => {
      storedStep(OnboardingStep.DONE);

      await service.completeOnboarding('u1');

      expect(set).not.toHaveBeenCalled();
      expect(getCurrentUser).toHaveBeenCalledWith('u1');
    });
  });
});
