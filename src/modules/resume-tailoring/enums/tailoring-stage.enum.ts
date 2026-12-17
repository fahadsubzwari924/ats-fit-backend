/**
 * Named steps of tailoring one resume, in order (J4). Mapping to the real
 * work in `ResumeGenerationOrchestratorService.runTailoringPipeline`:
 * - reading_job: profile check, input validation, the AI read of the job
 *   description and loading the resume content (in parallel)
 * - matching: ranking the resume's lines against the job's keywords and
 *   building the rewrite request (short; the fit check runs alongside)
 * - rewriting: the AI rewrite of the resume (the long step)
 * - building_pdf: rendering the PDF from the chosen template
 * - saving: change list, upload, saving the generation and linking it to
 *   its job
 */
export enum TailoringStage {
  READING_JOB = 'reading_job',
  MATCHING = 'matching',
  REWRITING = 'rewriting',
  BUILDING_PDF = 'building_pdf',
  SAVING = 'saving',
}
