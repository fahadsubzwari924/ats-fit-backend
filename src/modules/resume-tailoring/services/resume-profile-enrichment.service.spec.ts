import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ResumeProfileEnrichmentService } from './resume-profile-enrichment.service';
import { EnrichedResumeProfile } from '../../../database/entities/enriched-resume-profile.entity';
import { TailoringQuestion } from '../../../database/entities/tailoring-session.entity';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { ClaudeService } from '../../../shared/modules/external/services/claude.service';
import { PromptService } from '../../../shared/services/prompt.service';
import { ActiveProfileQuestionsService } from './active-profile-questions.service';
import { InMemoryRepository } from '../../../test-support/in-memory-repository';
import { TailoredContent } from '../interfaces/resume-extracted-keywords.interface';

describe('ResumeProfileEnrichmentService', () => {
  let service: ResumeProfileEnrichmentService;
  let questionFind: jest.Mock;

  const userId = '11111111-1111-1111-1111-111111111111';
  const resumeId = '22222222-2222-2222-2222-222222222222';

  beforeEach(async () => {
    questionFind = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ResumeProfileEnrichmentService,
        ActiveProfileQuestionsService,
        {
          provide: getRepositoryToken(EnrichedResumeProfile),
          useValue: {},
        },
        {
          provide: getRepositoryToken(TailoringQuestion),
          useValue: { find: questionFind },
        },
        {
          provide: getRepositoryToken(ExtractedResumeContent),
          useValue: {},
        },
        { provide: ClaudeService, useValue: {} },
        { provide: PromptService, useValue: {} },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockReturnValue('claude-haiku-4-5-20251001'),
          },
        },
      ],
    }).compile();

    service = module.get(ResumeProfileEnrichmentService);
  });

  describe('resolveTailoringContextForResume', () => {
    it('returns standard with empty facts when userId is missing', async () => {
      const r = await service.resolveTailoringContextForResume('', resumeId);
      expect(r).toEqual({ verifiedFacts: [], tailoringMode: 'standard' });
      expect(questionFind).not.toHaveBeenCalled();
    });

    it('returns standard with empty facts when no profile questions exist', async () => {
      questionFind
        .mockResolvedValueOnce([]) // getAnsweredProfileFacts
        .mockResolvedValueOnce([]); // stats query

      const r = await service.resolveTailoringContextForResume(
        userId,
        resumeId,
      );
      expect(r.tailoringMode).toBe('standard');
      expect(r.verifiedFacts).toEqual([]);
    });

    it('returns enhanced with facts when some questions answered with text', async () => {
      const answeredRow: Partial<TailoringQuestion> = {
        originalBulletPoint: 'Led team',
        userResponse: 'Team of 5',
        isAnswered: true,
      };
      const allRows: Partial<TailoringQuestion>[] = [
        { ...answeredRow, isAnswered: true },
        { isAnswered: false },
        { isAnswered: false },
      ];

      questionFind
        .mockResolvedValueOnce([answeredRow])
        .mockResolvedValueOnce(allRows as TailoringQuestion[]);

      const r = await service.resolveTailoringContextForResume(
        userId,
        resumeId,
      );
      expect(r.tailoringMode).toBe('enhanced');
      expect(r.verifiedFacts).toEqual([
        { originalBulletPoint: 'Led team', userResponse: 'Team of 5' },
      ]);
    });

    it('returns precision when all questions are answered', async () => {
      const rows: Partial<TailoringQuestion>[] = [
        {
          originalBulletPoint: 'a',
          userResponse: 'x',
          isAnswered: true,
        },
        {
          originalBulletPoint: 'b',
          userResponse: 'y',
          isAnswered: true,
        },
      ];

      questionFind
        .mockResolvedValueOnce(rows as TailoringQuestion[])
        .mockResolvedValueOnce(rows as TailoringQuestion[]);

      const r = await service.resolveTailoringContextForResume(
        userId,
        resumeId,
      );
      expect(r.tailoringMode).toBe('precision');
      expect(r.verifiedFacts).toHaveLength(2);
    });

    it('returns precision with empty verifiedFacts when responses are whitespace only', async () => {
      const rows: Partial<TailoringQuestion>[] = [
        { originalBulletPoint: 'a', userResponse: '   ', isAnswered: true },
      ];

      questionFind
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce(rows as TailoringQuestion[]);

      const r = await service.resolveTailoringContextForResume(
        userId,
        resumeId,
      );
      expect(r.verifiedFacts).toEqual([]);
      expect(r.tailoringMode).toBe('precision');
    });
  });

  describe('scoping to the active resume (after replace / restore)', () => {
    let scoped: ResumeProfileEnrichmentService;
    let extracts: InMemoryRepository<ExtractedResumeContent>;
    let questions: InMemoryRepository<TailoringQuestion>;
    let profiles: InMemoryRepository<EnrichedResumeProfile>;

    const content = (company: string): TailoredContent =>
      ({
        experience: [{ company, responsibilities: ['Built APIs'] }],
      }) as unknown as TailoredContent;

    const question = (
      id: string,
      extractedResumeContentId: string,
      isAnswered: boolean,
    ): TailoringQuestion =>
      ({
        id,
        userId,
        extractedResumeContentId,
        source: 'profile',
        workExperienceIndex: 0,
        bulletPointIndex: 0,
        originalBulletPoint: 'Built APIs',
        questionText: 'How many?',
        userResponse: null,
        isAnswered,
        orderIndex: 0,
      }) as unknown as TailoringQuestion;

    beforeEach(async () => {
      extracts = new InMemoryRepository([
        {
          id: 'old',
          userId,
          isActive: false,
          createdAt: new Date('2026-06-01'),
          structuredContent: content('OldCo'),
        },
        {
          id: 'new',
          userId,
          isActive: true,
          createdAt: new Date('2026-01-01'),
          structuredContent: content('NewCo'),
        },
      ] as ExtractedResumeContent[]);
      questions = new InMemoryRepository([
        question('old-q1', 'old', true),
        question('old-q2', 'old', true),
        question('new-q1', 'new', true),
        question('new-q2', 'new', false),
      ]);
      profiles = new InMemoryRepository([
        {
          id: 'old-profile',
          userId,
          extractedResumeContentId: 'old',
          updatedAt: new Date('2026-07-01'),
          version: 1,
        },
        {
          id: 'new-profile',
          userId,
          extractedResumeContentId: 'new',
          updatedAt: new Date('2026-02-01'),
          version: 1,
        },
      ] as EnrichedResumeProfile[]);

      const module = await Test.createTestingModule({
        providers: [
          ResumeProfileEnrichmentService,
          ActiveProfileQuestionsService,
          {
            provide: getRepositoryToken(EnrichedResumeProfile),
            useValue: profiles,
          },
          {
            provide: getRepositoryToken(TailoringQuestion),
            useValue: questions,
          },
          {
            provide: getRepositoryToken(ExtractedResumeContent),
            useValue: extracts,
          },
          { provide: ClaudeService, useValue: {} },
          { provide: PromptService, useValue: {} },
          { provide: ConfigService, useValue: { get: jest.fn() } },
        ],
      }).compile();
      scoped = module.get(ResumeProfileEnrichmentService);
    });

    it('getResumeProfileStatus counts only the active resume questions', async () => {
      const status = await scoped.getResumeProfileStatus(userId);

      expect(status.questionsTotal).toBe(2);
      expect(status.questionsAnswered).toBe(1);
      expect(status.profileCompleteness).toBe(0.5);
      expect(status.enrichedProfileId).toBe('new-profile');
      expect(status.tailoringMode).toBe('enhanced');
    });

    it('getProfileForUser returns the profile of the active resume, not the latest updated', async () => {
      await expect(scoped.getProfileForUser(userId)).resolves.toMatchObject({
        id: 'new-profile',
      });
    });

    it('getProfileForUser follows a restore back to the old profile', async () => {
      extracts.rows[0].isActive = true;
      extracts.rows[1].isActive = false;

      await expect(scoped.getProfileForUser(userId)).resolves.toMatchObject({
        id: 'old-profile',
      });
    });

    it('recalculateCompleteness updates the active resume profile only', async () => {
      await scoped.recalculateCompleteness(userId);

      const [oldProfile, newProfile] = profiles.rows;
      expect(newProfile.questionsTotal).toBe(2);
      expect(newProfile.questionsAnswered).toBe(1);
      expect(oldProfile.questionsTotal).toBeUndefined();
    });

    it('enrichProfile after a replace enriches the new resume', async () => {
      const enriched = await scoped.enrichProfile(userId);

      expect(enriched.id).toBe('new-profile');
      expect(enriched.questionsTotal).toBe(2);
      expect(enriched.originalContent).toEqual(content('NewCo'));
    });
  });

  describe('enrichProfile merging rewritten bullets', () => {
    const experience = {
      company: 'Acme',
      responsibilities: ['Built APIs', 'Ran on-call', 'Shipped billing'],
      achievements: ['Shipped billing', 'Won hackathon'],
    };
    // De-duplicated bullet order: 0 Built APIs, 1 Ran on-call, 2 Shipped billing, 3 Won hackathon

    const answered = (
      id: string,
      bulletPointIndex: number,
      orderIndex: number,
      userResponse = 'answer',
    ): TailoringQuestion =>
      ({
        id,
        userId,
        extractedResumeContentId: 'active',
        source: 'profile',
        workExperienceIndex: 0,
        bulletPointIndex,
        originalBulletPoint: 'x',
        questionText: 'q',
        userResponse,
        isAnswered: true,
        orderIndex,
      }) as unknown as TailoringQuestion;

    async function enrichWith(
      questionRows: TailoringQuestion[],
      rewrittenBullets: Array<{ index: number; bullet: string }>,
    ): Promise<TailoredContent> {
      const profiles = new InMemoryRepository<EnrichedResumeProfile>([]);
      const module = await Test.createTestingModule({
        providers: [
          ResumeProfileEnrichmentService,
          ActiveProfileQuestionsService,
          {
            provide: getRepositoryToken(EnrichedResumeProfile),
            useValue: profiles,
          },
          {
            provide: getRepositoryToken(TailoringQuestion),
            useValue: new InMemoryRepository(questionRows),
          },
          {
            provide: getRepositoryToken(ExtractedResumeContent),
            useValue: new InMemoryRepository([
              {
                id: 'active',
                userId,
                isActive: true,
                structuredContent: {
                  experience: [structuredClone(experience)],
                },
              } as unknown as ExtractedResumeContent,
            ]),
          },
          {
            provide: ClaudeService,
            useValue: {
              chatCompletion: jest.fn().mockResolvedValue({
                choices: [
                  {
                    message: { content: JSON.stringify({ rewrittenBullets }) },
                  },
                ],
              }),
            },
          },
          {
            provide: PromptService,
            useValue: {
              getProfileEnrichmentPromptParts: () => ({
                system: 's',
                user: 'u',
              }),
            },
          },
          { provide: ConfigService, useValue: { get: jest.fn() } },
        ],
      }).compile();

      const profile = await module
        .get(ResumeProfileEnrichmentService)
        .enrichProfile(userId);
      return profile.enrichedContent;
    }

    it('rewrites a bullet that lives in achievements', async () => {
      const enriched = await enrichWith(
        [answered('q1', 3, 0, 'We were 40 teams')],
        [{ index: 1, bullet: 'Won hackathon among 40 teams' }],
      );

      expect(enriched.experience[0].achievements).toEqual([
        'Shipped billing',
        'Won hackathon among 40 teams',
      ]);
    });

    it('pairs rewrites by their returned index, not array position', async () => {
      const enriched = await enrichWith(
        [answered('q1', 0, 0, '30 of them'), answered('q2', 1, 1, '12')],
        [
          { index: 2, bullet: 'Ran on-call for 12 services' },
          { index: 1, bullet: 'Built 30 APIs' },
        ],
      );

      expect(enriched.experience[0].responsibilities).toEqual([
        'Built 30 APIs',
        'Ran on-call for 12 services',
        'Shipped billing',
      ]);
    });

    it('rewrites a bullet listed in both responsibilities and achievements everywhere', async () => {
      const enriched = await enrichWith(
        [answered('q1', 2, 0, 'About 3k customers')],
        [{ index: 1, bullet: 'Shipped billing used by 3k customers' }],
      );

      expect(enriched.experience[0].responsibilities[2]).toBe(
        'Shipped billing used by 3k customers',
      );
      expect(enriched.experience[0].achievements[0]).toBe(
        'Shipped billing used by 3k customers',
      );
    });
    it('drops a rewrite with a number the user never gave (O5)', async () => {
      const enriched = await enrichWith(
        [
          answered('q1', 0, 0, 'Around 30 endpoints'),
          answered('q2', 1, 1, '12'),
        ],
        [
          { index: 1, bullet: 'Built 30 APIs serving 2,000,000 requests' },
          { index: 2, bullet: 'Ran on-call for 12 services' },
        ],
      );

      expect(enriched.experience[0].responsibilities).toEqual([
        'Built APIs',
        'Ran on-call for 12 services',
        'Shipped billing',
      ]);
    });
  });
});
