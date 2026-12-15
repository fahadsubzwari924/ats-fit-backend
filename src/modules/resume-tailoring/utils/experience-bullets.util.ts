import { Experience } from '../interfaces/resume-extracted-keywords.interface';

/**
 * Bullets of one experience in the order profile questions index them:
 * responsibilities then achievements, duplicates removed (first wins).
 * `TailoringQuestion.bulletPointIndex` points into this list.
 */
export function listExperienceBullets(exp: Experience): string[] {
  const seen = new Set<string>();
  return [...(exp.responsibilities ?? []), ...(exp.achievements ?? [])].filter(
    (bullet) => {
      if (seen.has(bullet)) return false;
      seen.add(bullet);
      return true;
    },
  );
}

/** Replaces every copy of `original` in the experience's bullet lists. */
export function replaceExperienceBullet(
  exp: Experience,
  original: string,
  rewritten: string,
): void {
  for (const bullets of [exp.responsibilities, exp.achievements]) {
    if (!Array.isArray(bullets)) continue;
    bullets.forEach((bullet, i) => {
      if (bullet === original) bullets[i] = rewritten;
    });
  }
}
