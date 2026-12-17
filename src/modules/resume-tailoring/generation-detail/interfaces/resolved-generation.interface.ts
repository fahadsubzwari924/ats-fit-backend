import type { GenerationChangeSet } from './generation-change-set.interface';
import type { EffectiveResume } from './effective-resume.interface';

/** The AI's change list and the resume with the user's decisions applied. */
export interface ResolvedGeneration {
  changeSet: GenerationChangeSet;
  effective: EffectiveResume;
}
