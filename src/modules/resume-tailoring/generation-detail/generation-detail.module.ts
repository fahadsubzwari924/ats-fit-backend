import { Module, forwardRef } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import IORedis from 'ioredis';
import { ResumeGeneration } from '../../../database/entities/resume-generations.entity';
import { User } from '../../../database/entities/user.entity';
import { ExternalModule } from '../../../shared/modules/external/external.module';
import { AuthModule } from '../../auth/auth.module';
import { ResumeTailoringModule } from '../resume-tailoring.module';
import { TailoredResumePdfStorageService } from '../services/tailored-resume-pdf-storage.service';
import { GENERATION_RENDER } from './constants/generation-render.constants';
import { GenerationDetailController } from './controllers/generation-detail.controller';
import { GenerationDetailService } from './services/generation-detail.service';
import { GenerationPdfRendererService } from './services/generation-pdf-renderer.service';
import { GenerationRenderService } from './services/generation-render.service';
import { GenerationRenderThrottleService } from './services/generation-render-throttle.service';
import { ChangeDecisionService } from './services/change-decision.service';
import { ChangeEditHonestyService } from './services/change-edit-honesty.service';
import { DecisionPdfService } from './services/decision-pdf.service';
import { EffectivePdfService } from './services/effective-pdf.service';
import { GenerationDecisionsRepository } from './repositories/generation-decisions.repository';

/**
 * Generation detail (J5), template re-render (J9) and accept / revert / edit
 * per change (J6). The change list itself
 * (`GenerationChangesService`) lives in ResumeTailoringModule because the
 * /generate headers and the diff endpoint use it too. Registered in AppModule
 * next to ResumeTailoringModule, so the dependency is one-way.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([ResumeGeneration, User]),
    ResumeTailoringModule,
    ExternalModule,
    forwardRef(() => AuthModule),
  ],
  controllers: [GenerationDetailController],
  providers: [
    {
      provide: GENERATION_RENDER.REDIS_PROVIDER_TOKEN,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new IORedis({
          host: config.get<string>('REDIS_HOST', 'localhost'),
          port: config.get<number>('REDIS_PORT', 6379),
          password: config.get<string>('REDIS_PASSWORD') || undefined,
          db: config.get<number>('REDIS_DB', 0),
          lazyConnect: true,
          maxRetriesPerRequest: 1,
        }),
    },
    TailoredResumePdfStorageService,
    GenerationDetailService,
    GenerationPdfRendererService,
    GenerationRenderService,
    GenerationRenderThrottleService,
    ChangeDecisionService,
    ChangeEditHonestyService,
    DecisionPdfService,
    EffectivePdfService,
    GenerationDecisionsRepository,
  ],
})
export class GenerationDetailModule {}
