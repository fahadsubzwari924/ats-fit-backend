import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ProfileQuestionsService } from './profile-questions.service';
import { ActiveProfileQuestionsService } from './active-profile-questions.service';
import { ResumeProfileEnrichmentService } from './resume-profile-enrichment.service';
import { ResumeQueueService } from './resume-queue.service';
import { TailoringQuestion } from '../../../database/entities/tailoring-session.entity';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { InMemoryRepository } from '../../../test-support/in-memory-repository';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { TailoredContent } from '../interfaces/resume-extracted-keywords.interface';

const USER_ID = 'user-1';

function buildExtract(
  id: string,
  company: string,
  isActive: boolean,
  createdAt: Date,
): ExtractedResumeContent {
  return {
    id,
    userId: USER_ID,
    isActive,
    createdAt,
    structuredContent: {
      experience: [{ company, position: 'Engineer' }],
    } as unknown as TailoredContent,
  } as ExtractedResumeContent;
}

function buildQuestion(
  id: string,
  extractedResumeContentId: string,
  isAnswered = false,
): TailoringQuestion {
  return {
    id,
    userId: USER_ID,
    extractedResumeContentId,
    source: 'profile',
    workExperienceIndex: 0,
    bulletPointIndex: 0,
    originalBulletPoint: `bullet ${id}`,
    questionText: `question ${id}`,
    questionCategory: 'metric',
    userResponse: isAnswered ? 'answer' : null,
    isAnswered,
    orderIndex: 0,
  } as unknown as TailoringQuestion;
}

describe('ProfileQuestionsService (scoped to the active resume)', () => {
  let service: ProfileQuestionsService;
  let extracts: InMemoryRepository<ExtractedResumeContent>;
  let questions: InMemoryRepository<TailoringQuestion>;
  let addProfileEnrichmentJob: jest.Mock;

  // Original resume (now archived) is the NEWEST row to prove we do not pick by createdAt.
  const oldExtract = buildExtract(
    'old',
    'OldCo',
    false,
    new Date('2026-06-01'),
  );
  const newExtract = buildExtract('new', 'NewCo', true, new Date('2026-01-01'));

  beforeEach(async () => {
    oldExtract.isActive = false;
    newExtract.isActive = true;
    extracts = new InMemoryRepository([oldExtract, newExtract]);
    questions = new InMemoryRepository([
      buildQuestion('old-q1', 'old', true),
      buildQuestion('old-q2', 'old', true),
      buildQuestion('new-q1', 'new'),
    ]);
    addProfileEnrichmentJob = jest.fn().mockResolvedValue(true);

    const moduleRef = await Test.createTestingModule({
      providers: [
        ProfileQuestionsService,
        ActiveProfileQuestionsService,
        { provide: getRepositoryToken(TailoringQuestion), useValue: questions },
        {
          provide: getRepositoryToken(ExtractedResumeContent),
          useValue: extracts,
        },
        {
          provide: ResumeProfileEnrichmentService,
          useValue: { recalculateCompleteness: jest.fn() },
        },
        { provide: ResumeQueueService, useValue: { addProfileEnrichmentJob } },
      ],
    }).compile();

    service = moduleRef.get(ProfileQuestionsService);
  });

  it('after a replace, lists only the new resume questions with its company', async () => {
    const listed = await service.listProfileQuestions(USER_ID);

    expect(listed.map((q) => q.id)).toEqual(['new-q1']);
    expect(listed[0].companyName).toBe('NewCo');
  });

  it('after a restore, the old questions come back', async () => {
    oldExtract.isActive = true;
    newExtract.isActive = false;

    const listed = await service.listProfileQuestions(USER_ID);

    expect(listed.map((q) => q.id).sort()).toEqual(['old-q1', 'old-q2']);
    expect(listed[0].companyName).toBe('OldCo');
  });

  it('returns no questions when the user has no active resume', async () => {
    newExtract.isActive = false;

    await expect(service.listProfileQuestions(USER_ID)).resolves.toEqual([]);
  });

  it('counts completion on the active resume only and queues enrichment once all are answered', async () => {
    const result = await service.answerQuestion(USER_ID, {
      questionId: 'new-q1',
      response: 'Cut latency by 40%',
    });

    expect(result).toEqual({
      saved: true,
      profileCompleteness: 1,
      enrichedProfileId: null,
    });
    expect(addProfileEnrichmentJob).toHaveBeenCalledWith(USER_ID);
  });

  it('does not count archived answers toward the active resume', async () => {
    questions.rows.push(buildQuestion('new-q2', 'new'));

    const result = await service.answerQuestion(USER_ID, {
      questionId: 'new-q1',
      response: 'Led 4 engineers',
    });

    expect(result.profileCompleteness).toBe(0.5);
    expect(addProfileEnrichmentJob).not.toHaveBeenCalled();
  });

  it('rejects answering a question that belongs to an archived resume', async () => {
    await expect(
      service.answerQuestion(USER_ID, { questionId: 'old-q1', response: 'x' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
