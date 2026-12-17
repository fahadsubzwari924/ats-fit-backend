import type { TailoringStage } from '../enums/tailoring-stage.enum';

/** A tailoring step has begun. */
export interface TailoringStageUpdate {
  stage: TailoringStage;
  /**
   * Bullets whose text the rewrite changed. Known once rewriting is done,
   * so it is sent with `building_pdf` and later steps.
   */
  bulletsChanged?: number;
}

/**
 * Told about every step as it begins. A listener that throws is logged and
 * ignored: progress reporting never fails a tailoring.
 */
export type TailoringStageListener = (
  update: TailoringStageUpdate,
) => Promise<void>;
