import type { Experience } from '../../interfaces/resume-extracted-keywords.interface';
import type {
  BulletDiff,
  ExperienceDiff,
} from '../../interfaces/enhanced-resume-diff.interface';
import { GENERATION_CHANGE_IDS } from '../constants/generation-change.constants';
import type {
  BulletChangeIds,
  RestoredBullet,
} from '../interfaces/effective-resume.interface';

/** AI text of the closest kept bullet that came before original line k. */
function anchorFor(
  bullets: BulletDiff[],
  originalIndex: number,
): string | null {
  let anchor: { index: number; text: string } | null = null;
  for (const bullet of bullets) {
    const index = bullet.originalIndex;
    if (bullet.changeType === 'removed' || index === undefined) continue;
    if (index < originalIndex && (!anchor || index > anchor.index)) {
      anchor = { index, text: bullet.optimized };
    }
  }
  return anchor?.text ?? null;
}

function restoredBullets(
  roleIndex: number,
  role: ExperienceDiff,
  texts: Map<string, string>,
): RestoredBullet[] {
  return role.bulletChanges
    .filter((bullet) => bullet.changeType === 'removed')
    .map((bullet, position) => {
      const originalIndex = bullet.originalIndex ?? position;
      const changeId = GENERATION_CHANGE_IDS.removedBullet(
        roleIndex,
        originalIndex,
      );
      return {
        changeId,
        text: texts.get(changeId) ?? '',
        originalIndex,
        anchor: anchorFor(role.bulletChanges, originalIndex),
      };
    })
    .filter((restored) => restored.text.length > 0)
    .sort((a, b) => a.originalIndex - b.originalIndex);
}

/** An empty list stays absent when the AI's role had none. */
function keepAbsent(source: string[] | undefined, bullets: string[]): string[] {
  return source === undefined && bullets.length === 0
    ? (source as unknown as string[])
    : bullets;
}

/** AI text → change id of the changed (not removed) bullets of a role. */
function changedBulletIds(
  roleIndex: number,
  role: ExperienceDiff,
): Map<string, string> {
  const ids = new Map<string, string>();
  role.bulletChanges.forEach((bullet, position) => {
    if (bullet.changeType === 'removed' || bullet.changeType === 'unchanged') {
      return;
    }
    ids.set(
      bullet.optimized,
      GENERATION_CHANGE_IDS.bullet(roleIndex, position),
    );
  });
  return ids;
}

/**
 * One role with the decisions applied: changed bullets take their decided
 * text ('' drops them), restored lines go back after the bullet that came
 * before them on the original (first when none did).
 */
function applyToRole(
  roleIndex: number,
  tailoredRole: Experience,
  roleDiff: ExperienceDiff | undefined,
  texts: Map<string, string>,
  ids: Map<string, string>,
): Experience {
  const aiIds = roleDiff
    ? changedBulletIds(roleIndex, roleDiff)
    : new Map<string, string>();
  const restored = roleDiff ? restoredBullets(roleIndex, roleDiff, texts) : [];
  const placed = new Set<RestoredBullet>();
  const keep = (text: string, changeId: string | undefined): string[] => {
    if (changeId) ids.set(text, changeId);
    return [text];
  };
  const restoreAfter = (anchor: string | null): string[] =>
    restored
      .filter((line) => line.anchor === anchor && !placed.has(line))
      .flatMap((line) => {
        placed.add(line);
        return keep(line.text, line.changeId);
      });
  const rewrite = (bullets: string[] | undefined): string[] =>
    (bullets ?? []).flatMap((aiText) => {
      const changeId = aiIds.get(aiText);
      const decided = changeId ? texts.get(changeId) : undefined;
      const text = decided ?? aiText;
      return [...(text ? keep(text, changeId) : []), ...restoreAfter(aiText)];
    });

  const leading = restoreAfter(null);
  const responsibilities = [
    ...leading,
    ...rewrite(tailoredRole.responsibilities),
  ];
  const achievements = rewrite(tailoredRole.achievements);
  const orphans = restored.filter((line) => !placed.has(line));
  orphans.forEach((line) => keep(line.text, line.changeId));
  const titleId = GENERATION_CHANGE_IDS.roleTitle(roleIndex);
  const allResponsibilities = [
    ...responsibilities,
    ...orphans.map((line) => line.text),
  ];
  return {
    ...tailoredRole,
    position: texts.get(titleId) || tailoredRole.position,
    responsibilities: keepAbsent(
      tailoredRole.responsibilities,
      allResponsibilities,
    ),
    achievements: keepAbsent(tailoredRole.achievements, achievements),
  };
}

/**
 * The experience with the decisions applied. Roles the AI dropped come back
 * (after the kept ones) when one of their lines is restored.
 */
export function buildEffectiveExperience(
  tailoredRoles: Experience[],
  originalRoles: Experience[],
  roleDiffs: ExperienceDiff[],
  texts: Map<string, string>,
): { roles: Experience[]; bulletChangeIds: BulletChangeIds } {
  const bulletChangeIds: BulletChangeIds = new Map();
  const roles = tailoredRoles.map((role, roleIndex) => {
    const ids = new Map<string, string>();
    bulletChangeIds.set(roleIndex, ids);
    return applyToRole(roleIndex, role, roleDiffs[roleIndex], texts, ids);
  });
  roleDiffs.slice(tailoredRoles.length).forEach((roleDiff, offset) => {
    const roleIndex = tailoredRoles.length + offset;
    const restored = restoredBullets(roleIndex, roleDiff, texts);
    const originalRole = originalRoles[roleIndex];
    if (!restored.length || !originalRole) return;
    const ids = new Map(restored.map((line) => [line.text, line.changeId]));
    bulletChangeIds.set(roles.length, ids);
    roles.push({
      ...originalRole,
      responsibilities: restored.map((line) => line.text),
      achievements: [],
    });
  });
  return { roles, bulletChangeIds };
}
