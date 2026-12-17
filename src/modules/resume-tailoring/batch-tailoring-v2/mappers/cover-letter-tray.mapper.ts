import type { ResumeGeneration } from '../../../../database/entities/resume-generations.entity';
import type { CoverLetterTrayItem } from '../interfaces/tailoring-run-tray.interface';

/** A generation whose letter is being written, as a jobs-tray item. */
export function toCoverLetterTrayItem(
  generation: ResumeGeneration,
): CoverLetterTrayItem {
  const startedAt = (
    generation.cover_letter_started_at ?? new Date()
  ).toISOString();
  return {
    kind: 'cover_letter',
    id: generation.id,
    generationId: generation.id,
    jobApplicationId: generation.job_application_id ?? null,
    jobPosition: generation.job_position ?? null,
    companyName: generation.company_name ?? null,
    status: 'processing',
    createdAt: startedAt,
    startedAt,
  };
}
