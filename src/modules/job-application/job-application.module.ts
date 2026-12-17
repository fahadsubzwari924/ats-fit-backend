import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JobApplicationController } from './job-application.controller';
import { JobApplicationInterviewController } from './controllers/job-application-interview.controller';
import { JobApplicationStatusController } from './controllers/job-application-status.controller';
import { JobApplicationNoteController } from './controllers/job-application-note.controller';
import { JobApplicationNoteService } from './services/job-application-note.service';
import { JobApplicationNote } from '../../database/entities/job-application-note.entity';
import { JobApplicationEvent } from '../../database/entities/job-application-event.entity';
import { JobApplicationTimelineController } from './controllers/job-application-timeline.controller';
import { JobApplicationTimelineService } from './services/job-application-timeline.service';
import { JobApplicationEventService } from './services/job-application-event.service';
import { JobApplicationService } from './job-application.service';
import { JobApplicationInterviewService } from './services/job-application-interview.service';
import { JobTailoringLinkService } from './services/job-tailoring-link.service';
import { JobApplicationStatusService } from './services/job-application-status.service';
import { JobApplicationArchiveService } from './services/job-application-archive.service';
import { JobApplicationResponseService } from './services/job-application-response.service';
import { JobApplication } from '../../database/entities/job-application.entity';
import { JobApplicationInterview } from '../../database/entities/job-application-interview.entity';
import { ResumeGeneration } from '../../database/entities/resume-generations.entity';
import { User } from '../../database/entities/user.entity';
import { SharedModule } from '../../shared/shared.module';
import { FieldSelectionService } from '../../shared/services/field-selection.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      JobApplication,
      JobApplicationInterview,
      JobApplicationNote,
      JobApplicationEvent,
      ResumeGeneration,
      User,
    ]),
    SharedModule,
  ],
  controllers: [
    JobApplicationController,
    JobApplicationInterviewController,
    JobApplicationStatusController,
    JobApplicationNoteController,
    JobApplicationTimelineController,
  ],
  providers: [
    JobApplicationService,
    JobApplicationInterviewService,
    JobTailoringLinkService,
    JobApplicationStatusService,
    JobApplicationArchiveService,
    JobApplicationResponseService,
    JobApplicationNoteService,
    JobApplicationTimelineService,
    JobApplicationEventService,
    FieldSelectionService,
  ],
  exports: [
    JobApplicationService,
    JobApplicationInterviewService,
    JobTailoringLinkService,
    JobApplicationNoteService,
    JobApplicationResponseService,
  ],
})
export class JobApplicationModule {}
