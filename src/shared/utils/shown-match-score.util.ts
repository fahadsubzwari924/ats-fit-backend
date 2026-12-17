import type { ResumeGeneration } from '../../database/entities/resume-generations.entity';

/**
 * The "after" match score to show: the user's version when they changed
 * lines (J6), else the tailoring's. Old rows have no user's version.
 */
export function shownMatchScoreAfter(
  generation: Pick<
    ResumeGeneration,
    'matchScoreAfter' | 'effectiveMatchScoreAfter'
  >,
): number | null {
  return (
    generation.effectiveMatchScoreAfter ?? generation.matchScoreAfter ?? null
  );
}

/** SQL for the same choice, given the generation's table alias. */
export const shownMatchScoreAfterSql = (alias: string): string =>
  `COALESCE(${alias}.effective_match_score_after, ${alias}.match_score_after)`;
