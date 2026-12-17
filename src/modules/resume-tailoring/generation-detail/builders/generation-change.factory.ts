import {
  GenerationChangeKind,
  GenerationChangeSource,
  GenerationChangeStatus,
} from '../enums/generation-change.enum';
import type { GenerationChange } from '../interfaces/generation-change.interface';
import type { GenerationChangeDraft } from '../interfaces/generation-change-draft.interface';
import { keywordsBroughtIn, newNumbersIn } from './change-text.util';

/**
 * Fills the derived fields of a change: keywords brought in, numbers added,
 * `reworded` unless a source is given, status `pending` (J6 is later).
 */
export function createGenerationChange(
  draft: GenerationChangeDraft,
  newlyAddedKeywords: string[],
): GenerationChange {
  const isRemoval = draft.kind === GenerationChangeKind.REMOVED;
  return {
    id: draft.id,
    kind: draft.kind,
    section: draft.section,
    ...(draft.experienceIndex === undefined
      ? {}
      : { experienceIndex: draft.experienceIndex }),
    original: draft.original,
    tailored: draft.tailored,
    source: draft.resolution?.source ?? GenerationChangeSource.REWORDED,
    ...(draft.resolution?.sourceDetail
      ? { sourceDetail: draft.resolution.sourceDetail }
      : {}),
    keywordsAdded: isRemoval
      ? []
      : keywordsBroughtIn(draft.original, draft.tailored, newlyAddedKeywords),
    numbersAdded: isRemoval
      ? 0
      : newNumbersIn(draft.original, draft.tailored).length,
    status: GenerationChangeStatus.PENDING,
  };
}
