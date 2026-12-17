import type { TailoredContent } from '../../interfaces/resume-extracted-keywords.interface';

/** Bullet text → change id, per role index of the effective content. */
export type BulletChangeIds = Map<number, Map<string, string>>;

/** The tailored content with the user's decisions applied (J6). */
export interface EffectiveResume {
  content: TailoredContent;
  /** Change ids of the effective bullets, for the paper. */
  bulletChangeIds: BulletChangeIds;
  /** False when the decisions leave the AI's content as it is. */
  isChangedByYou: boolean;
}

/** A replacement for one line: '' removes it. */
export interface LineReplacement {
  changeId: string;
  text: string;
}

/** A removed bullet coming back, placed after `anchor` (AI text) or first. */
export interface RestoredBullet {
  changeId: string;
  text: string;
  originalIndex: number;
  anchor: string | null;
}
