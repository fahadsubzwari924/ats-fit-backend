import type {
  DiffChangeType,
  EnhancedResumeDiff,
} from '../../interfaces/enhanced-resume-diff.interface';
import {
  GENERATION_CHANGE_IDS,
  GENERATION_CHANGE_SECTIONS,
} from '../constants/generation-change.constants';
import { GenerationChangeKind } from '../enums/generation-change.enum';
import type { GenerationChangeDraft } from '../interfaces/generation-change-draft.interface';

const kindFor = (
  changeType: DiffChangeType,
  kind: GenerationChangeKind,
): GenerationChangeKind =>
  changeType === 'removed' ? GenerationChangeKind.REMOVED : kind;

function headlineDrafts(diff: EnhancedResumeDiff): GenerationChangeDraft[] {
  const headline = diff.headline;
  if (!headline || headline.changeType === 'unchanged') return [];
  return [
    {
      id: GENERATION_CHANGE_IDS.HEADLINE,
      kind: kindFor(headline.changeType, GenerationChangeKind.TITLE),
      section: GENERATION_CHANGE_SECTIONS.HEADLINE,
      original: headline.original,
      tailored: headline.optimized,
    },
  ];
}

function summaryDrafts(diff: EnhancedResumeDiff): GenerationChangeDraft[] {
  const summary = diff.summary;
  if (!summary || summary.changeType === 'unchanged') return [];
  const isRemoved = !summary.optimized && !!summary.original;
  return [
    {
      id: GENERATION_CHANGE_IDS.SUMMARY,
      kind: isRemoved
        ? GenerationChangeKind.REMOVED
        : GenerationChangeKind.SUMMARY,
      section: GENERATION_CHANGE_SECTIONS.SUMMARY,
      original: summary.original,
      tailored: summary.optimized,
    },
  ];
}

/** One change per skill group that gained or lost a skill. */
function skillsDrafts(diff: EnhancedResumeDiff): GenerationChangeDraft[] {
  return (diff.skills?.byCategory ?? [])
    .filter((group) => group.added.length > 0 || group.removed.length > 0)
    .map((group) => ({
      id: GENERATION_CHANGE_IDS.skills(group.category),
      kind: GenerationChangeKind.SKILLS,
      section: GENERATION_CHANGE_SECTIONS.SKILLS,
      original: group.original.join(', '),
      tailored: group.optimized.join(', '),
    }));
}

function removedLineDrafts(
  lines: string[] | undefined,
  section: string,
  idOf: (index: number) => string,
): GenerationChangeDraft[] {
  return (lines ?? []).map((line, index) => ({
    id: idOf(index),
    kind: GenerationChangeKind.REMOVED,
    section,
    original: line,
    tailored: '',
  }));
}

/** Changes above the experience: headline, summary, skills. */
export function buildTopSectionChanges(
  diff: EnhancedResumeDiff,
): GenerationChangeDraft[] {
  return [
    ...headlineDrafts(diff),
    ...summaryDrafts(diff),
    ...skillsDrafts(diff),
  ];
}

/** Education and certificate lines the new resume no longer has. */
export function buildRemovedSectionLines(
  diff: EnhancedResumeDiff,
): GenerationChangeDraft[] {
  return [
    ...removedLineDrafts(
      diff.removedEducation,
      GENERATION_CHANGE_SECTIONS.EDUCATION,
      GENERATION_CHANGE_IDS.removedEducation,
    ),
    ...removedLineDrafts(
      diff.removedCertifications,
      GENERATION_CHANGE_SECTIONS.CERTIFICATIONS,
      GENERATION_CHANGE_IDS.removedCertification,
    ),
  ];
}
