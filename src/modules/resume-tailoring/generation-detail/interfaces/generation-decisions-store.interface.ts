import type { ChangeDecisions } from './change-decision.interface';
import type { StoredEffectivePdf } from './generation-render.interface';

/** What a save checks against: the stored effective PDF and version. */
export interface DecisionsSnapshot {
  effectivePdfKey: string | null;
  version: number;
}

/** One conditional save of the decisions and the PDF built from them. */
export interface SavedDecisions {
  decisions: ChangeDecisions | null;
  /** Null when the decisions leave the AI's PDF as the one to download. */
  effectivePdf: StoredEffectivePdf | null;
  /** Match score of the user's version; null without one. */
  matchScoreAfter: number | null;
  expectedVersion: number;
  /** The template the effective PDF was built with. */
  templateId: string | null;
}
