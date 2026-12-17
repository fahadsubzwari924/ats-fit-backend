import type { KeywordMatchScoringService } from '../../resume-tailoring/services/keyword-match-scoring.service';
import { KEYWORD_FAST_PATH_REASONS } from '../constants/fit-reason.constants';
import { JobRelevanceKeywordFastPathService } from './job-relevance-keyword-fast-path.service';

function fastPathScoring(score: number): JobRelevanceKeywordFastPathService {
  const scorer = {
    computeScore: () => score,
  } as unknown as KeywordMatchScoringService;
  return new JobRelevanceKeywordFastPathService(scorer);
}

describe('JobRelevanceKeywordFastPathService reasons (J7)', () => {
  const jd = 'Node.js TypeScript Postgres engineer';

  it('uses the fixed strong-overlap wording', () => {
    const result = fastPathScoring(90).tryScore('profile', jd);
    expect(result?.dimensions.techStack.reason).toBe(
      KEYWORD_FAST_PATH_REASONS.strongOverlap.techStack,
    );
    expect(result?.dimensions.roleType.reason).toBe(
      KEYWORD_FAST_PATH_REASONS.strongOverlap.roleType,
    );
  });

  it('uses the fixed weak-overlap wording', () => {
    const result = fastPathScoring(5).tryScore('profile', jd);
    expect(result?.dimensions.techStack.reason).toBe(
      KEYWORD_FAST_PATH_REASONS.weakOverlap.techStack,
    );
  });

  it('asks the model when the overlap is in between', () => {
    expect(fastPathScoring(50).tryScore('profile', jd)).toBeNull();
  });
});
