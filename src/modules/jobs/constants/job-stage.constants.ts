import { ApplicationStatus } from '../../../database/entities/job-application.entity';
import { JobStage } from '../enums/job-stage.enum';

/**
 * Single source of truth for status → stage (design-system ux-patterns):
 * Saved = wishlist, interested; Applied = applied; Interviewing = screening,
 * technical round, interviewed; Offer = offer, accepted; Closed = rejected,
 * declined, withdrawn. Used by the stage filter and the list response.
 */
export const JOB_STAGE_BY_STATUS: Readonly<
  Record<ApplicationStatus, JobStage>
> = {
  [ApplicationStatus.WISHLIST]: JobStage.SAVED,
  [ApplicationStatus.INTERESTED]: JobStage.SAVED,
  [ApplicationStatus.APPLIED]: JobStage.APPLIED,
  [ApplicationStatus.SCREENING]: JobStage.INTERVIEWING,
  [ApplicationStatus.TECHNICAL_ROUND]: JobStage.INTERVIEWING,
  [ApplicationStatus.INTERVIEWED]: JobStage.INTERVIEWING,
  [ApplicationStatus.OFFER_RECEIVED]: JobStage.OFFER,
  [ApplicationStatus.ACCEPTED]: JobStage.OFFER,
  [ApplicationStatus.OFFER_DECLINED]: JobStage.CLOSED,
  [ApplicationStatus.REJECTED]: JobStage.CLOSED,
  [ApplicationStatus.WITHDRAWN]: JobStage.CLOSED,
};

export function jobStageOf(status: ApplicationStatus): JobStage {
  return JOB_STAGE_BY_STATUS[status];
}
