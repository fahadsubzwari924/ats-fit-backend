/**
 * Input contract for `JobApplicationService.trackTailoringApplication` and
 * `JobTailoringLinkService.recordTailoredGeneration`.
 *
 * Both the single-tailoring orchestrator and the batch processor have these
 * fields already in scope when a resume generation completes successfully,
 * so the service does not re-read the resume_generations row.
 */
export interface ITrackTailoringApplication {
  userId: string;
  resumeGenerationId: string;
  companyName: string;
  jobPosition: string;
  jobDescription: string;
  /**
   * The job (job_applications row) the tailoring was started from. When set,
   * the generation attaches to that row instead of creating a new one.
   */
  jobApplicationId?: string;
}

/** Input for attaching a finished generation to an existing job. */
export interface IAttachGenerationToJob {
  userId: string;
  jobApplicationId: string;
  resumeGenerationId: string;
}
