import type { ResumeGeneration } from '../database/entities/resume-generations.entity';
import type { ExtractedResumeContent } from '../database/entities/extracted-resume-content.entity';
import type { TailoringQuestion } from '../database/entities/tailoring-session.entity';
import { InMemoryRepository } from './in-memory-repository';
import { experience, tailoredContent } from './tailored-content-fixtures';
import { ChangesDiffComputationService } from '../modules/resume-tailoring/services/changes-diff-computation.service';
import { KeywordMatchScoringService } from '../modules/resume-tailoring/services/keyword-match-scoring.service';
import type { ActiveProfileQuestionsService } from '../modules/resume-tailoring/services/active-profile-questions.service';
import { GenerationSourceService } from '../modules/resume-tailoring/generation-detail/services/generation-source.service';
import { GenerationChangesService } from '../modules/resume-tailoring/generation-detail/services/generation-changes.service';
import { GenerationDetailService } from '../modules/resume-tailoring/generation-detail/services/generation-detail.service';

export const OWNER = 'user-a';
export const RESUME_TEXT = 'Ada Lovelace resume text';

/** The uploaded resume as read. */
export const originalResume = tailoredContent({
  summary: 'Backend engineer.',
  experience: [
    experience({
      responsibilities: [
        'Reduced API latency for the checkout service',
        'Mentored junior engineers',
        'Organised team offsites',
      ],
    }),
  ],
});

/** What tailoring produced from it. */
export const tailoredResume = tailoredContent({
  summary: 'Backend engineer who builds fast checkout APIs with Redis.',
  experience: [
    experience({
      responsibilities: [
        'Reduced checkout API latency from 800ms to 200ms using Redis caching',
        'Mentored 3 junior engineers',
      ],
    }),
  ],
});

export function question(
  overrides: Partial<TailoringQuestion> = {},
): TailoringQuestion {
  return {
    id: 'q-1',
    userId: OWNER,
    extractedResumeContentId: 'extract-1',
    workExperienceIndex: 0,
    bulletPointIndex: 0,
    isAnswered: true,
    userResponse: 'p95 went from 800ms to 200ms',
    orderIndex: 0,
    ...overrides,
  } as TailoringQuestion;
}

export function generation(
  overrides: Partial<ResumeGeneration> = {},
): ResumeGeneration {
  return {
    id: 'gen-1',
    user_id: OWNER,
    original_content: RESUME_TEXT,
    tailored_content: tailoredResume,
    candidate_content: originalResume,
    job_analysis: {
      technical: { mandatorySkills: ['Redis', 'Kubernetes'] },
      keywords: { primary: ['caching'] },
    },
    template_id: 'tpl-1',
    job_application_id: 'job-1',
    company_name: 'Acme',
    job_position: 'Backend Engineer',
    matchScoreBefore: 62.4,
    matchScoreAfter: 79.6,
    preGenerationRelevance: null,
    page_count: null,
    changes_diff: null,
    created_at: new Date('2026-12-17T10:00:00Z'),
    ...overrides,
  } as ResumeGeneration;
}

/** The detail service on in-memory rows (real diff and change builders). */
export function detailServiceWith(
  generations: ResumeGeneration[],
  questions: TailoringQuestion[] = [question()],
): GenerationDetailService {
  const { sources, changes } = changeServicesWith(generations, questions);
  return new GenerationDetailService(sources, changes);
}

/** The change-list services on in-memory rows. */
export function changeServicesWith(
  generations: ResumeGeneration[],
  questions: TailoringQuestion[] = [question()],
): { sources: GenerationSourceService; changes: GenerationChangesService } {
  const extracts = new InMemoryRepository<ExtractedResumeContent>([
    {
      id: 'extract-1',
      userId: OWNER,
      extractedText: RESUME_TEXT,
      structuredContent: originalResume,
    } as ExtractedResumeContent,
  ]);
  const profileQuestions = {
    findForExtract: jest.fn().mockResolvedValue(questions),
  } as unknown as ActiveProfileQuestionsService;
  const sources = new GenerationSourceService(
    new InMemoryRepository(generations) as never,
    extracts as never,
    profileQuestions,
  );
  const changes = new GenerationChangesService(
    sources,
    new ChangesDiffComputationService(new KeywordMatchScoringService()),
  );
  return { sources, changes };
}
