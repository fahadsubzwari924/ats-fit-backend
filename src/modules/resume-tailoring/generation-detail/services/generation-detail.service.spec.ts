import { ScoreBand } from '../../../../shared/enums/score-band.enum';
import { JobRelevanceVerdict } from '../../../job-relevance/enums/job-relevance-verdict.enum';
import { JobRelevanceEngine } from '../../../job-relevance/enums/job-relevance-engine.enum';
import { JobRelevanceDimensionLabel } from '../../../job-relevance/enums/job-relevance-dimension-label.enum';
import {
  GenerationChangeKind,
  GenerationChangeSource,
  GenerationChangeStatus,
} from '../enums/generation-change.enum';
import {
  GenerationDetailMissing,
  GenerationOriginalSource,
} from '../enums/generation-original-source.enum';
import {
  OWNER,
  detailServiceWith,
  generation,
  question,
} from '../../../../test-support/generation-detail-fixtures';

describe('GenerationDetailService (J5)', () => {
  it('lists every change once, with stable ids, and counts only from them', async () => {
    const detail = await detailServiceWith([generation()]).getDetail(
      'gen-1',
      OWNER,
    );

    expect(detail.changes.map((change) => change.id)).toEqual([
      'summary',
      'exp0-b0',
      'exp0-b1',
      'exp0-r2',
    ]);
    expect(detail.counts.total).toBe(detail.changes.length);
    expect(detail.counts.byKind).toEqual({
      [GenerationChangeKind.SUMMARY]: 1,
      [GenerationChangeKind.BULLET]: 2,
      [GenerationChangeKind.SKILLS]: 0,
      [GenerationChangeKind.TITLE]: 0,
      [GenerationChangeKind.REMOVED]: 1,
    });
    expect(
      detail.changes.every(
        (change) => change.status === GenerationChangeStatus.PENDING,
      ),
    ).toBe(true);
    expect(detail.unchangedBullets).toBe(0);
  });

  it('includes the removed line (TODO 17)', async () => {
    const service = detailServiceWith([generation()]);
    const detail = await service.getDetail('gen-1', OWNER);
    expect(detail.changes.find((c) => c.id === 'exp0-r2')).toMatchObject({
      kind: GenerationChangeKind.REMOVED,
      original: 'Organised team offsites',
      tailored: '',
    });
  });

  it('marks a line "from your answer" only when it adds a number from that answer', async () => {
    const detail = await detailServiceWith([generation()]).getDetail(
      'gen-1',
      OWNER,
    );
    const [, fromAnswer, reworded] = detail.changes;

    expect(fromAnswer).toMatchObject({
      source: GenerationChangeSource.ANSWER,
      sourceDetail: { questionId: 'q-1', employer: 'Brightline', label: 'Q1' },
      numbersAdded: 2,
    });
    // Adds "3", but nobody answered a question on that line.
    expect(reworded.source).toBe(GenerationChangeSource.REWORDED);
    expect(reworded.sourceDetail).toBeUndefined();
    expect(detail.counts.bySource[GenerationChangeSource.ANSWER]).toBe(1);
  });

  it('an answer whose numbers are not used leaves the line "reworded"', async () => {
    const detail = await detailServiceWith(
      [generation()],
      [question({ userResponse: 'about 40 percent' })],
    ).getDetail('gen-1', OWNER);
    expect(detail.changes[1].source).toBe(GenerationChangeSource.REWORDED);
  });

  it('tags changed lines on the paper with their change id', async () => {
    const { resume } = await detailServiceWith([generation()]).getDetail(
      'gen-1',
      OWNER,
    );
    expect(resume.summary?.changeId).toBe('summary');
    expect(resume.experience[0].bullets.map((b) => b.changeId)).toEqual([
      'exp0-b0',
      'exp0-b1',
    ]);
    expect(JSON.stringify(resume)).not.toMatch(/s3|amazonaws|pdf_s3_key/i);
  });

  it('rounds the match score once: 62.4 → 62, 79.6 → 80, delta 18', async () => {
    const { matchScore } = await detailServiceWith([generation()]).getDetail(
      'gen-1',
      OWNER,
    );
    expect(matchScore).toEqual({
      before: 62,
      after: 80,
      delta: 18,
      band: ScoreBand.STRONG,
      bandLabel: 'Strong',
    });
  });

  it('keyword coverage: added, still missing, and locked must-haves', async () => {
    const dim = { score: 70, label: JobRelevanceDimensionLabel.ALIGNED };
    const detail = await detailServiceWith([
      generation({
        preGenerationRelevance: {
          score: 70,
          verdict: JobRelevanceVerdict.HIGH,
          dimensions: { techStack: dim, roleType: dim, experienceLevel: dim },
          gaps: ['Kubernetes'],
          strengths: [],
          mandatoryTechs: [
            { name: 'Kubernetes (K8s)', presentInProfile: false },
            { name: 'Redis', presentInProfile: true },
          ],
          engine: JobRelevanceEngine.LLM,
          model: 'm',
          latencyMs: 1,
          cacheKey: null,
          computedAt: '2026-12-17T00:00:00Z',
          acknowledgedLowFit: false,
        },
      }),
    ]).getDetail('gen-1', OWNER);

    expect(detail.keywordCoverage).toEqual({
      target: ['Redis', 'Kubernetes', 'caching'],
      matchedBefore: [],
      added: ['Redis', 'caching'],
      stillMissing: ['Kubernetes'],
      locked: ['Kubernetes'],
    });
    expect(detail.fit).toMatchObject({
      band: ScoreBand.GOOD,
      verdict: JobRelevanceVerdict.MEDIUM,
    });
    // Counted once across the summary and the bullet that both add Redis.
    expect(detail.counts.keywordsAdded).toBe(2);
  });

  it("another user's generation is not found", async () => {
    await expect(
      detailServiceWith([generation()]).getDetail('gen-1', 'user-b'),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('an old generation whose resume file is gone still has changes, all "reworded"', async () => {
    const detail = await detailServiceWith([
      generation({ original_content: 'some other text' }),
    ]).getDetail('gen-1', OWNER);

    expect(detail.originalSource).toBe(
      GenerationOriginalSource.TAILORING_INPUT,
    );
    expect(detail.changes.length).toBeGreaterThan(0);
    expect(
      detail.changes.every(
        (change) => change.source === GenerationChangeSource.REWORDED,
      ),
    ).toBe(true);
    expect(detail.missing).toContain(GenerationDetailMissing.ANSWER_SOURCES);
  });

  it('a generation with nothing to compare returns the paper and says what is missing', async () => {
    const detail = await detailServiceWith([
      generation({
        original_content: '',
        candidate_content: null,
        job_analysis: null,
        matchScoreBefore: null as never,
        matchScoreAfter: null as never,
      }),
    ]).getDetail('gen-1', OWNER);

    expect(detail.changes).toEqual([]);
    expect(detail.counts.total).toBe(0);
    expect(detail.resume.experience[0].bullets).toHaveLength(2);
    expect(detail.matchScore).toBeNull();
    expect(detail.missing).toEqual(
      expect.arrayContaining([
        GenerationDetailMissing.CHANGES,
        GenerationDetailMissing.KEYWORD_COVERAGE,
        GenerationDetailMissing.MATCH_SCORE,
        GenerationDetailMissing.FIT,
        GenerationDetailMissing.PAGE_COUNT,
      ]),
    );
  });
});
