import { TailoringStage } from '../enums/tailoring-stage.enum';

/** The tailoring steps in the order the pipeline runs them. */
export const TAILORING_STAGES: ReadonlyArray<TailoringStage> = [
  TailoringStage.READING_JOB,
  TailoringStage.MATCHING,
  TailoringStage.REWRITING,
  TailoringStage.BUILDING_PDF,
  TailoringStage.SAVING,
];
