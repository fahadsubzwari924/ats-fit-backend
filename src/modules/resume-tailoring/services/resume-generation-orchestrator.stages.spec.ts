import { ResumeGenerationOrchestratorService } from './resume-generation-orchestrator.service';
import { KeywordMatchScoringService } from './keyword-match-scoring.service';
import { UserType } from '../../../database/entities/user.entity';
import { JobRelevanceVerdict } from '../../job-relevance/enums/job-relevance-verdict.enum';
import { TailoringStage } from '../enums/tailoring-stage.enum';
import { TAILORING_STAGES } from '../constants/tailoring-stage.constants';
import type { TailoringStageUpdate } from '../interfaces/tailoring-stage.interface';

const experience = (bullets: string[]) => [
  { company: 'Acme', position: 'Dev', responsibilities: bullets },
];

const TWO_PAGE_PDF = Buffer.from(
  '%PDF-1.7 1 0 obj <</Type /Pages /Count 2>> 2 0 obj <</Type /Page>> 3 0 obj <</Type /Page>>',
).toString('base64');
const createdRows: object[] = [];

function buildOrchestrator(calls: string[]) {
  const track =
    <T>(name: string, value: T) =>
    () => {
      calls.push(name);
      return Promise.resolve(value);
    };
  const jobAnalysis = {
    keywords: { primary: ['nestjs'] },
    technical: { mandatorySkills: ['nestjs'] },
  };
  return new ResumeGenerationOrchestratorService(
    {
      validateGenerationRequest: track('validate', { isValid: true }),
    } as never,
    { analyzeJobDescription: track('analyze', jobAnalysis) } as never,
    {
      processResumeContent: track('content', {
        content: { experience: experience(['Built APIs', 'Ran CI']) },
        rawContent: {},
        originalText: 'Built APIs',
        source: 'database_existing',
      }),
    } as never,
    {
      optimizeResumeContent: track('rewrite', {
        optimizedContent: {
          experience: experience(['Built NestJS APIs', 'Ran CI']),
        },
        optimizationMetrics: { sectionsOptimized: 1 },
      }),
    } as never,
    {
      generateOptimizedResumePdf: track('pdf', {
        pdfContent: TWO_PAGE_PDF,
        filename: 'a.pdf',
        generationMetadata: { pdfSizeBytes: 1 },
      }),
    } as never,
    { uploadGeneratedPdf: track('upload', 'key') } as never,
    { computeChecks: () => ({ passed: 1, total: 1 }) } as never,
    { computeQuantified: () => ({ before: 0, after: 0, total: 0 }) } as never,
    {
      computeDiff: () => {
        calls.push('diff');
        return { keywordAnalysis: { newlyAdded: [] }, sectionsChanged: 1 };
      },
    } as never,
    {
      hasProcessedResume: track('profile', true),
      getActiveExtractedContent: () => Promise.resolve(null),
    } as never,
    { computeScore: () => 50 } as never,
    { classify: () => ({ before: 50, after: 50, delta: 0 }) } as never,
    {
      score: () =>
        Promise.resolve({ score: 90, verdict: JobRelevanceVerdict.HIGH }),
    } as never,
    { getProfileForUser: () => Promise.resolve(null) } as never,
    {
      create: (row: object) => {
        createdRows.push(row);
        return row;
      },
      save: track('save', { id: 'gen-1' }),
      update: () => Promise.resolve(undefined),
    } as never,
    { findOne: () => Promise.resolve({ full_name: 'Sam' }) } as never,
    { recordTailoredGeneration: track('link', undefined) } as never,
  );
}

describe('ResumeGenerationOrchestratorService named stages (J4)', () => {
  beforeEach(() => {
    jest
      .spyOn(KeywordMatchScoringService, 'buildKeywordSet')
      .mockReturnValue([] as never);
  });
  afterEach(() => jest.restoreAllMocks());

  it('reports reading_job → matching → rewriting → building_pdf → saving, each before its work', async () => {
    const calls: string[] = [];
    const updates: TailoringStageUpdate[] = [];
    const orchestrator = buildOrchestrator(calls);

    const result = await orchestrator.generateOptimizedResume({
      jobDescription: 'x'.repeat(80),
      jobPosition: 'Engineer',
      companyName: 'Acme',
      templateId: 'template-1',
      userContext: {
        userId: 'user-a',
        userType: UserType.REGISTERED,
        plan: 'premium',
      },
      onStage: (update) => {
        updates.push(update);
        calls.push(`stage:${update.stage}`);
        return Promise.resolve();
      },
    });

    expect(result.kind).toBe('pdf');
    expect(updates.map((update) => update.stage)).toEqual(TAILORING_STAGES);
    const order = (name: string) => calls.indexOf(name);
    expect(order('stage:reading_job')).toBeLessThan(order('analyze'));
    expect(order('stage:rewriting')).toBeLessThan(order('rewrite'));
    expect(order('stage:building_pdf')).toBeGreaterThan(order('rewrite'));
    expect(order('stage:building_pdf')).toBeLessThan(order('pdf'));
    expect(order('stage:saving')).toBeLessThan(order('save'));
    expect(order('link')).toBeGreaterThan(order('save'));
  });

  it('counts the rewritten bullets once rewriting is done', async () => {
    const updates: TailoringStageUpdate[] = [];
    await buildOrchestrator([]).generateOptimizedResume({
      jobDescription: 'x'.repeat(80),
      jobPosition: 'Engineer',
      companyName: 'Acme',
      templateId: 'template-1',
      userContext: {
        userId: 'user-a',
        userType: UserType.REGISTERED,
        plan: 'premium',
      },
      onStage: (update) => {
        updates.push(update);
        return Promise.resolve();
      },
    });
    const pdfStage = updates.find(
      (update) => update.stage === TailoringStage.BUILDING_PDF,
    );
    expect(pdfStage?.bulletsChanged).toBe(1);
    expect(updates[0].bulletsChanged).toBeUndefined();
  });

  it('never fails the tailoring when the stage listener throws', async () => {
    const result = await buildOrchestrator([]).generateOptimizedResume({
      jobDescription: 'x'.repeat(80),
      jobPosition: 'Engineer',
      companyName: 'Acme',
      templateId: 'template-1',
      userContext: {
        userId: 'user-a',
        userType: UserType.REGISTERED,
        plan: 'premium',
      },
      onStage: () => Promise.reject(new Error('db down')),
    });
    expect(result.kind).toBe('pdf');
  });

  it('stores the page count with the first generation', async () => {
    createdRows.length = 0;
    await buildOrchestrator([]).generateOptimizedResume({
      jobDescription: 'x'.repeat(80),
      jobPosition: 'Engineer',
      companyName: 'Acme',
      templateId: 'template-1',
      userContext: {
        userId: 'user-a',
        userType: UserType.REGISTERED,
        plan: 'premium',
      },
    });
    expect(createdRows[0]).toMatchObject({ page_count: 2 });
  });
});
