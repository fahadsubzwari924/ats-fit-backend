import type { GenerationChangeKind } from '../enums/generation-change.enum';
import type { ChangeSourceResolution } from './change-source-resolution.interface';

/** The parts of a change a builder decides; the factory derives the rest. */
export interface GenerationChangeDraft {
  id: string;
  kind: GenerationChangeKind;
  section: string;
  experienceIndex?: number;
  original: string;
  tailored: string;
  resolution?: ChangeSourceResolution;
}
