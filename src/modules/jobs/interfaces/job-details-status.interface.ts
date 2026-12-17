/** Which job fields were filled from the job description in this request. */
export interface JobDetailsFromDescriptionFlags {
  jobPosition: boolean;
  companyName: boolean;
}

/**
 * Position / company state after a fit check. A field the user typed is
 * never overwritten; a filled one should be shown as "check it".
 */
export interface JobDetailsStatus {
  detailsFromDescription: JobDetailsFromDescriptionFlags;
  /** True while position or company is still empty: ask the user to type it. */
  detailsNeeded: boolean;
}
