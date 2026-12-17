import type { GenerationChangeSource } from '../enums/generation-change.enum';
import type { GenerationChangeSourceDetail } from './generation-change.interface';

export interface ChangeSourceResolution {
  source: GenerationChangeSource;
  sourceDetail?: GenerationChangeSourceDetail;
}
