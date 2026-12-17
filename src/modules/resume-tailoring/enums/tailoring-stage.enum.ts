/**
 * Named steps of tailoring one resume, in order (J4). Mapping to the real
 * work in `ResumeGenerationOrchestratorService.runTailoringPipeline`:
 * - reading_job: profile check, input validation, the AI read of the job
 *   description and loading the resume content (in parallel)
 * - rewriting: the AI rewrite of the resume (the long step; it also ranks
 *   the resume's lines against the job, which has no separate step: there
 *   is no stage without real work behind it)
 * - building_pdf: rendering the PDF from the chosen template
 * - saving: change list, upload, saving the generation and linking it to
 *   its job
 */
export enum TailoringStage {
  READING_JOB = 'reading_job',
  REWRITING = 'rewriting',
  BUILDING_PDF = 'building_pdf',
  SAVING = 'saving',
}
