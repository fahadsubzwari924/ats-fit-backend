import type {
  Experience,
  Skills,
  TailoredContent,
} from '../../interfaces/resume-extracted-keywords.interface';
import { listExperienceBullets } from '../../utils/experience-bullets.util';
import { toPaperContact } from '../../../user/mappers/resume-paper-contact.mapper';
import { flattenSkills } from '../../../user/mappers/resume-paper.mapper';
import { GENERATION_CHANGE_IDS } from '../constants/generation-change.constants';
import type { BulletChangeIds } from '../interfaces/effective-resume.interface';
import type {
  GenerationPaperExperience,
  GenerationPaperLine,
  GenerationResumePaper,
} from '../interfaces/generation-detail.interface';

const textOrNull = (value: string | null | undefined): string | null =>
  value?.trim() ? value.trim() : null;

function line(
  text: string | null,
  id: string,
  changeIds: Set<string>,
): GenerationPaperLine | null {
  if (!text) return null;
  return changeIds.has(id) ? { text, changeId: id } : { text };
}

function datesOf(role: Experience): string | null {
  const range = [role.startDate, role.endDate]
    .map(textOrNull)
    .filter(Boolean)
    .join(' – ');
  return range || textOrNull(role.duration);
}

/** Bullet j is change `exp{i}-b{j}`, unless the decisions moved lines. */
function bulletLine(
  text: string,
  roleIndex: number,
  bulletIndex: number,
  changeIds: Set<string>,
  decidedIds: Map<string, string> | undefined,
): GenerationPaperLine {
  if (!decidedIds) {
    const id = GENERATION_CHANGE_IDS.bullet(roleIndex, bulletIndex);
    return line(text, id, changeIds) ?? { text };
  }
  const changeId = decidedIds.get(text);
  return changeId ? { text, changeId } : { text };
}

function toPaperRole(
  role: Experience,
  roleIndex: number,
  changeIds: Set<string>,
  decidedIds: Map<string, string> | undefined,
): GenerationPaperExperience {
  const titleId = GENERATION_CHANGE_IDS.roleTitle(roleIndex);
  return {
    company: role.company ?? '',
    role: role.position ?? '',
    ...(changeIds.has(titleId) ? { roleChangeId: titleId } : {}),
    location: textOrNull(role.location),
    dates: datesOf(role),
    // Same order as the diff (responsibilities then achievements), so
    // bullet j here is change `exp{i}-b{j}`.
    bullets: listExperienceBullets(role).map((text, bulletIndex) =>
      bulletLine(text, roleIndex, bulletIndex, changeIds, decidedIds),
    ),
  };
}

/**
 * The tailored resume as printed, changed lines tagged with their change id.
 * With the user's decisions applied (J6), `bulletChangeIds` says which
 * bullet is which change.
 */
export function toGenerationResumePaper(
  tailored: TailoredContent,
  changeIds: Set<string>,
  bulletChangeIds?: BulletChangeIds,
): GenerationResumePaper {
  return {
    name: textOrNull(tailored.contactInfo?.name),
    headline: line(
      textOrNull(tailored.title),
      GENERATION_CHANGE_IDS.HEADLINE,
      changeIds,
    ),
    contact: toPaperContact(tailored.contactInfo, tailored.title),
    summary: line(
      textOrNull(tailored.summary),
      GENERATION_CHANGE_IDS.SUMMARY,
      changeIds,
    ),
    experience: (tailored.experience ?? []).map((role, roleIndex) =>
      toPaperRole(
        role,
        roleIndex,
        changeIds,
        bulletChangeIds?.get(roleIndex) ??
          (bulletChangeIds ? new Map<string, string>() : undefined),
      ),
    ),
    skills: {
      flat: flattenSkills(tailored.skills),
      grouped: tailored.skills ?? ({} as Skills),
    },
    education: tailored.education ?? [],
    certifications: Array.isArray(tailored.certifications)
      ? tailored.certifications
      : [],
  };
}
