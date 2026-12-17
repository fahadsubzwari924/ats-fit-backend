import { JACCARD_SIMILARITY_THRESHOLD } from '../../../shared/constants/resume-tailoring.constants';
import type { BulletDiff } from '../interfaces/enhanced-resume-diff.interface';
import { findAddedKeywords, jaccardSimilarity } from './resume-diff-text.util';

function closestUnusedOriginal(
  originalBullets: string[],
  used: Set<number>,
  optimizedBullet: string,
): { index: number; similarity: number } {
  let best = { index: -1, similarity: -1 };
  originalBullets.forEach((originalBullet, index) => {
    if (used.has(index)) return;
    const similarity = jaccardSimilarity(originalBullet, optimizedBullet);
    if (similarity > best.similarity) best = { index, similarity };
  });
  return best;
}

/**
 * Pairs each optimized bullet with the closest unused original bullet
 * (greedy Jaccard). Results follow the optimized order, so result `j` is
 * bullet `j` of the new resume; original bullets that matched nothing are
 * appended as `removed` (TODO 17) so a dropped line is never hidden.
 */
export function matchExperienceBullets(
  originalBullets: string[],
  optimizedBullets: string[],
  targetKeywords: string[],
): BulletDiff[] {
  const used = new Set<number>();
  const results: BulletDiff[] = optimizedBullets.map((optimized) => {
    const best = closestUnusedOriginal(originalBullets, used, optimized);
    if (best.index < 0 || best.similarity < JACCARD_SIMILARITY_THRESHOLD) {
      return {
        changeType: 'added',
        original: '',
        optimized,
        addedKeywords: findAddedKeywords('', optimized, targetKeywords),
        similarity: 0,
      };
    }
    used.add(best.index);
    const original = originalBullets[best.index];
    return {
      changeType:
        original.trim() === optimized.trim() ? 'unchanged' : 'modified',
      original,
      optimized,
      addedKeywords: findAddedKeywords(original, optimized, targetKeywords),
      similarity: Math.round(best.similarity * 100) / 100,
      originalIndex: best.index,
    };
  });
  originalBullets.forEach((original, originalIndex) => {
    if (used.has(originalIndex)) return;
    results.push({
      changeType: 'removed',
      original,
      optimized: '',
      addedKeywords: [],
      similarity: 0,
      originalIndex,
    });
  });
  return results;
}
