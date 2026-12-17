import {
  GenerationChangeKind,
  GenerationChangeSource,
} from '../enums/generation-change.enum';
import type {
  GenerationChange,
  GenerationChangeCounts,
} from '../interfaces/generation-change.interface';

function tally<T extends string>(
  values: readonly T[],
  pick: (change: GenerationChange) => T,
  changes: GenerationChange[],
): Record<T, number> {
  const totals = Object.fromEntries(
    values.map((value) => [value, 0]),
  ) as Record<T, number>;
  for (const change of changes) totals[pick(change)] += 1;
  return totals;
}

/** Every total the client shows, from the change list only (J5, KB 2). */
export function countGenerationChanges(
  changes: GenerationChange[],
): GenerationChangeCounts {
  const keywords = new Set(
    changes.flatMap((change) =>
      change.keywordsAdded.map((keyword) => keyword.toLowerCase()),
    ),
  );
  const sections = new Set(
    changes.map(
      (change) => `${change.section}#${change.experienceIndex ?? ''}`,
    ),
  );
  return {
    total: changes.length,
    byKind: tally(
      Object.values(GenerationChangeKind),
      (change) => change.kind,
      changes,
    ),
    bySource: tally(
      Object.values(GenerationChangeSource),
      (change) => change.source,
      changes,
    ),
    keywordsAdded: keywords.size,
    numbersAdded: changes.reduce((sum, change) => sum + change.numbersAdded, 0),
    linesWithNewNumbers: changes.filter((change) => change.numbersAdded > 0)
      .length,
    sectionsChanged: sections.size,
  };
}
