import type { KeywordCoverageAnalysis } from '../../interfaces/enhanced-resume-diff.interface';
import type { JobRelevanceResult } from '../../../job-relevance/interfaces/job-relevance.interface';
import type { GenerationKeywordCoverage } from '../interfaces/generation-detail.interface';

const MIN_MATCH_LENGTH = 2;
const normalize = (text: string): string => text.toLowerCase().trim();

/** "Kubernetes" matches the must-have "Kubernetes (K8s)" and vice versa. */
export function sameTech(keyword: string, tech: string): boolean {
  const [a, b] = [normalize(keyword), normalize(tech)];
  if (a.length < MIN_MATCH_LENGTH || b.length < MIN_MATCH_LENGTH) {
    return a === b;
  }
  return a === b || a.includes(b) || b.includes(a);
}

/**
 * `locked` = must-have technologies the fit check found nowhere in the
 * profile ∩ keywords still missing after tailoring: tailoring can't add them
 * honestly.
 */
export function toGenerationKeywordCoverage(
  analysis: KeywordCoverageAnalysis | null,
  fit: JobRelevanceResult | null,
): GenerationKeywordCoverage {
  const stillMissing = analysis?.stillMissing ?? [];
  const absentMustHaves = (fit?.mandatoryTechs ?? [])
    .filter((tech) => !tech.presentInProfile)
    .map((tech) => tech.name);
  return {
    target: analysis?.targetKeywords ?? [],
    matchedBefore: analysis?.originalMatches ?? [],
    added: analysis?.newlyAdded ?? [],
    stillMissing,
    locked: stillMissing.filter((keyword) =>
      absentMustHaves.some((tech) => sameTech(keyword, tech)),
    ),
  };
}
