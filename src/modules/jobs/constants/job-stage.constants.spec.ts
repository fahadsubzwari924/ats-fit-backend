import { ApplicationStatus } from '../../../database/entities/job-application.entity';
import { JobStage } from '../enums/job-stage.enum';
import { JOB_STAGE_BY_STATUS } from './job-stage.constants';

describe('job stage mapping', () => {
  it('maps every status to the approved stage', () => {
    expect(JOB_STAGE_BY_STATUS).toEqual({
      wishlist: JobStage.SAVED,
      interested: JobStage.SAVED,
      applied: JobStage.APPLIED,
      screening: JobStage.INTERVIEWING,
      technical_round: JobStage.INTERVIEWING,
      interviewed: JobStage.INTERVIEWING,
      offer_received: JobStage.OFFER,
      accepted: JobStage.OFFER,
      offer_declined: JobStage.CLOSED,
      rejected: JobStage.CLOSED,
      withdrawn: JobStage.CLOSED,
    });
    expect(Object.keys(JOB_STAGE_BY_STATUS).sort()).toEqual(
      Object.values(ApplicationStatus).sort(),
    );
  });
});
