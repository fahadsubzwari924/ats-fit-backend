import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JobApplication } from '../../database/entities/job-application.entity';
import { ResumeGeneration } from '../../database/entities/resume-generations.entity';
import { JobApplicationModule } from '../job-application/job-application.module';
import { ResumeTailoringModule } from '../resume-tailoring/resume-tailoring.module';
import { JobsController } from './jobs.controller';
import { JobPageService } from './services/job-page.service';
import { JobFitService } from './services/job-fit.service';
import { JobDetailsFillService } from './services/job-details-fill.service';
import { JobListService } from './services/job-list.service';
import { JobListRepository } from './repositories/job-list.repository';
import { JobInterviewReminderRepository } from './repositories/job-interview-reminder.repository';
import { JobByGenerationController } from './controllers/job-by-generation.controller';

/**
 * Jobs before tailoring (J1) and the one jobs list (J2). Sits above JobApplicationModule (the rows) and
 * ResumeTailoringModule (the fit check) so neither has to import the other
 * for this feature.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([JobApplication, ResumeGeneration]),
    JobApplicationModule,
    ResumeTailoringModule,
  ],
  controllers: [JobsController, JobByGenerationController],
  providers: [
    JobPageService,
    JobFitService,
    JobDetailsFillService,
    JobListService,
    JobListRepository,
    JobInterviewReminderRepository,
  ],
  /** Tailoring runs save pasted jobs through `POST /jobs`'s service (J4). */
  exports: [JobPageService],
})
export class JobsModule {}
