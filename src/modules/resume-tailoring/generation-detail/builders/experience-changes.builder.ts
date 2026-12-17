import type {
  BulletDiff,
  ExperienceDiff,
} from '../../interfaces/enhanced-resume-diff.interface';
import {
  GENERATION_CHANGE_IDS,
  GENERATION_CHANGE_SECTIONS,
} from '../constants/generation-change.constants';
import { GenerationChangeKind } from '../enums/generation-change.enum';
import type { AnsweredQuestion } from '../interfaces/generation-change-set.interface';
import type { GenerationChangeDraft } from '../interfaces/generation-change-draft.interface';
import { resolveBulletSource } from './answer-source.resolver';

function bulletDraft(
  roleIndex: number,
  role: ExperienceDiff,
  bullet: BulletDiff,
  position: number,
  answeredQuestions: Map<string, AnsweredQuestion>,
): GenerationChangeDraft {
  const section = GENERATION_CHANGE_SECTIONS.experience(role.company);
  if (bullet.changeType === 'removed') {
    return {
      id: GENERATION_CHANGE_IDS.removedBullet(
        roleIndex,
        bullet.originalIndex ?? position,
      ),
      kind: GenerationChangeKind.REMOVED,
      section,
      experienceIndex: roleIndex,
      original: bullet.original,
      tailored: '',
    };
  }
  return {
    id: GENERATION_CHANGE_IDS.bullet(roleIndex, position),
    kind: GenerationChangeKind.BULLET,
    section,
    experienceIndex: roleIndex,
    original: bullet.original,
    tailored: bullet.optimized,
    resolution: resolveBulletSource(
      roleIndex,
      role.company,
      bullet,
      answeredQuestions,
    ),
  };
}

/**
 * Changes of one role: its job title, then each changed bullet. Bullet
 * position `j` is its place on the new resume (removed lines come last in the
 * diff and use their original position in the id instead).
 */
export function buildRoleChanges(
  roleIndex: number,
  role: ExperienceDiff,
  answeredQuestions: Map<string, AnsweredQuestion>,
): GenerationChangeDraft[] {
  const drafts: GenerationChangeDraft[] = [];
  if (role.titleChanged) {
    drafts.push({
      id: GENERATION_CHANGE_IDS.roleTitle(roleIndex),
      kind: GenerationChangeKind.TITLE,
      section: GENERATION_CHANGE_SECTIONS.experience(role.company),
      experienceIndex: roleIndex,
      original: role.originalTitle,
      tailored: role.optimizedTitle,
    });
  }
  role.bulletChanges.forEach((bullet, position) => {
    if (bullet.changeType === 'unchanged') return;
    drafts.push(
      bulletDraft(roleIndex, role, bullet, position, answeredQuestions),
    );
  });
  return drafts;
}

/** Bullets kept word for word on roles the new resume still has. */
export function countUnchangedBullets(roles: ExperienceDiff[]): number {
  return roles
    .filter((role) => role.changeType !== 'removed')
    .flatMap((role) => role.bulletChanges)
    .filter((bullet) => bullet.changeType === 'unchanged').length;
}
