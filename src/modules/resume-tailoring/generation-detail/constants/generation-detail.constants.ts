import type { ResumeGeneration } from '../../../../database/entities/resume-generations.entity';

/**
 * Columns the detail, the diff and the header counts read. Leaves out the
 * PDF storage key and the cover letter.
 */
export const GENERATION_SOURCE_COLUMNS: ReadonlyArray<keyof ResumeGeneration> =
  [
    'id',
    'user_id',
    'original_content',
    'tailored_content',
    'candidate_content',
    'job_analysis',
    'template_id',
    'job_application_id',
    'company_name',
    'job_position',
    'matchScoreBefore',
    'matchScoreAfter',
    'preGenerationRelevance',
    'page_count',
    'created_at',
  ];
