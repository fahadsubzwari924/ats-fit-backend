import type { ResumeGeneration } from '../../../../database/entities/resume-generations.entity';
import type { TailoringQuestion } from '../../../../database/entities/tailoring-session.entity';
import type { TailoredContent } from '../../interfaces/resume-extracted-keywords.interface';
import type { GenerationOriginalSource } from '../enums/generation-original-source.enum';

/** A generation with the original resume it is compared against. */
export interface GenerationSource {
  generation: ResumeGeneration;
  original: TailoredContent | null;
  originalSource: GenerationOriginalSource;
  /** Profile questions of that original resume (empty when unknown). */
  questions: TailoringQuestion[];
}
