import { TAILORING_STAGES } from '../constants/tailoring-stage.constants';
import type { TailoringStage } from '../enums/tailoring-stage.enum';
import type { Experience } from '../interfaces/resume-extracted-keywords.interface';
import { listExperienceBullets } from './experience-bullets.util';

/** 1-based position of a step; 0 while the job hasn't started. */
export function tailoringStageStep(stage: TailoringStage | null): number {
  return stage ? TAILORING_STAGES.indexOf(stage) + 1 : 0;
}

/**
 * Bullets in the rewritten resume whose exact text is not in the original
 * resume. A plain count for the progress line ("6 bullets rewritten"); the
 * full change list is computed separately when the generation is saved.
 */
export function countChangedBullets(
  originalExperience: Experience[] | undefined,
  rewrittenExperience: Experience[] | undefined,
): number {
  const originalBullets = new Set(
    (originalExperience ?? []).flatMap(listExperienceBullets),
  );
  return (rewrittenExperience ?? [])
    .flatMap(listExperienceBullets)
    .filter((bullet) => !originalBullets.has(bullet)).length;
}
