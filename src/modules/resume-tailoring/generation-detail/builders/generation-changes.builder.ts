import type { GenerationChange } from '../interfaces/generation-change.interface';
import type { GenerationChangeContext } from '../interfaces/generation-change-set.interface';
import { buildRoleChanges } from './experience-changes.builder';
import {
  buildRemovedSectionLines,
  buildTopSectionChanges,
} from './section-changes.builder';
import { createGenerationChange } from './generation-change.factory';

/**
 * The one list of changes (J5), in reading order: headline, summary, skills,
 * each role (title, bullets, removed lines), then removed education and
 * certificate lines.
 */
export function buildGenerationChanges(
  context: GenerationChangeContext,
): GenerationChange[] {
  const { diff, answeredQuestions } = context;
  const drafts = [
    ...buildTopSectionChanges(diff),
    ...diff.experience.flatMap((role, roleIndex) =>
      buildRoleChanges(roleIndex, role, answeredQuestions),
    ),
    ...buildRemovedSectionLines(diff),
  ];
  const newlyAdded = diff.keywordAnalysis?.newlyAdded ?? [];
  return drafts.map((draft) => createGenerationChange(draft, newlyAdded));
}
