import type {
  Certification,
  Education,
  Skills,
  TailoredContent,
} from '../../interfaces/resume-extracted-keywords.interface';
import type { EnhancedResumeDiff } from '../../interfaces/enhanced-resume-diff.interface';
import {
  describeCertification,
  describeEducation,
} from '../../utils/resume-section-removals.util';
import { CHANGE_DECISION } from '../constants/change-decision.constants';
import { GENERATION_CHANGE_IDS } from '../constants/generation-change.constants';
import type { EffectiveResume } from '../interfaces/effective-resume.interface';
import { buildEffectiveExperience } from './effective-experience.builder';

/** "Go, Rust" → ["Go", "Rust"]. */
export function splitSkills(text: string): string[] {
  return text
    .split(CHANGE_DECISION.SKILL_SEPARATOR)
    .map((skill) => skill.trim())
    .filter(Boolean);
}

function effectiveSkills(
  skills: Skills | undefined,
  diff: EnhancedResumeDiff,
  texts: Map<string, string>,
): Skills | undefined {
  if (!skills) return skills;
  const decided = { ...skills } as unknown as Record<string, string[]>;
  for (const group of diff.skills?.byCategory ?? []) {
    const text = texts.get(GENERATION_CHANGE_IDS.skills(group.category));
    if (text !== undefined) decided[group.category] = splitSkills(text);
  }
  return decided as unknown as Skills;
}

/** Original entries whose removal the user reverted, appended once. */
function restoredEntries<T>(
  kept: T[] | undefined,
  originalEntries: T[],
  removedLines: string[] | undefined,
  idOf: (index: number) => string,
  describe: (entry: T) => string,
  texts: Map<string, string>,
): T[] {
  const restored = (removedLines ?? [])
    .filter((_, index) => texts.has(idOf(index)))
    .map((line) => originalEntries.find((entry) => describe(entry) === line))
    .filter((entry): entry is T => !!entry && !(kept ?? []).includes(entry));
  return restored.length ? [...(kept ?? []), ...restored] : kept;
}

function asCertifications(content: TailoredContent | null): Certification[] {
  return Array.isArray(content?.certifications) ? content.certifications : [];
}

const asList = <T>(entries: T[] | undefined): T[] | undefined =>
  Array.isArray(entries) ? entries : undefined;

/**
 * The AI's tailored content with the user's decisions applied (J6):
 * reverted → the original text, edited → the user's text, a reverted removal
 * brings the line back. `texts` comes from `buildDecidedTexts`.
 */
export function buildEffectiveResume(
  tailored: TailoredContent,
  original: TailoredContent | null,
  diff: EnhancedResumeDiff | null,
  texts: Map<string, string>,
): EffectiveResume {
  if (!diff || texts.size === 0) {
    return {
      content: tailored,
      bulletChangeIds: new Map(),
      isChangedByYou: false,
    };
  }
  const headline = texts.get(GENERATION_CHANGE_IDS.HEADLINE);
  const summary = texts.get(GENERATION_CHANGE_IDS.SUMMARY);
  const { roles, bulletChangeIds } = buildEffectiveExperience(
    tailored.experience ?? [],
    original?.experience ?? [],
    diff.experience,
    texts,
  );
  const content: TailoredContent = {
    ...tailored,
    ...(headline === undefined ? {} : { title: headline }),
    ...(summary === undefined ? {} : { summary }),
    skills: effectiveSkills(tailored.skills, diff, texts),
    experience: roles,
    education: restoredEntries<Education>(
      tailored.education,
      original?.education ?? [],
      diff.removedEducation,
      GENERATION_CHANGE_IDS.removedEducation,
      describeEducation,
      texts,
    ),
    certifications: restoredEntries<Certification>(
      asList(tailored.certifications),
      asCertifications(original),
      diff.removedCertifications,
      GENERATION_CHANGE_IDS.removedCertification,
      describeCertification,
      texts,
    ),
  };
  return {
    content,
    bulletChangeIds,
    isChangedByYou: JSON.stringify(content) !== JSON.stringify(tailored),
  };
}
