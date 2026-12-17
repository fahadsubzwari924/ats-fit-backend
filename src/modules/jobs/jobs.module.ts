import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JobApplication } from '../../database/entities/job-application.entity';
import { JobApplicationModule } from '../job-application/job-application.module';
import { ResumeTailoringModule } from '../resume-tailoring/resume-tailoring.module';
import { JobsController } from './jobs.controller';
import { JobPageService } from './services/job-page.service';
import { JobFitService } from './services/job-fit.service';

/**
 * Jobs before tailoring (J1). Sits above JobApplicationModule (the rows) and
 * ResumeTailoringModule (the fit check) so neither has to import the other
 * for this feature.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([JobApplication]),
    JobApplicationModule,
    ResumeTailoringModule,
  ],
  controllers: [JobsController],
  providers: [JobPageService, JobFitService],
})
export class JobsModule {}
