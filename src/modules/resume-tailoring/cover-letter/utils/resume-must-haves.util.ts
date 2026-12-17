import type { KeywordCoverageAnalysis } from '../../interfaces/enhanced-resume-diff.interface';
import type { MandatoryTechAnalysis } from '../../../job-relevance/interfaces/job-relevance.interface';
import { sameTech } from '../../generation-detail/mappers/generation-keyword-coverage.mapper';

/**
 * The job's must-haves the tailored resume has (owner, 18 Dec 2026): J5
 * target keywords that are must-haves and are not still missing after
 * tailoring (matched before or added), plus the fit's must-have techs found
 * in the profile. Skills the resume lacks are never listed. A fit tech that
 * names the same tech as one already listed ("Kubernetes (K8s)") is skipped.
 */
export function mustHavesInResume(
  coverage: KeywordCoverageAnalysis | null,
  mandatorySkills: string[],
  fitTechs: MandatoryTechAnalysis[],
): string[] {
  const stillMissing = new Set(
    (coverage?.stillMissing ?? []).map((keyword) => keyword.toLowerCase()),
  );
  const fromCoverage = (coverage?.targetKeywords ?? []).filter(
    (keyword) =>
      !stillMissing.has(keyword.toLowerCase()) &&
      mandatorySkills.some((skill) => sameTech(keyword, skill)),
  );
  const fromFit = fitTechs
    .filter((tech) => tech.presentInProfile)
    .map((tech) => tech.name)
    .filter((name) => !fromCoverage.some((listed) => sameTech(listed, name)));
  return [...fromCoverage, ...fromFit];
}
