import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ResumeGeneration } from '../../../database/entities/resume-generations.entity';
import { AuthModule } from '../../auth/auth.module';
import { ResumeTailoringModule } from '../resume-tailoring.module';
import { GenerationDetailController } from './controllers/generation-detail.controller';
import { GenerationDetailService } from './services/generation-detail.service';

/**
 * Generation detail (J5). The change list itself
 * (`GenerationChangesService`) lives in ResumeTailoringModule because the
 * /generate headers and the diff endpoint use it too. Registered in AppModule
 * next to ResumeTailoringModule, so the dependency is one-way.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([ResumeGeneration]),
    ResumeTailoringModule,
    forwardRef(() => AuthModule),
  ],
  controllers: [GenerationDetailController],
  providers: [GenerationDetailService],
})
export class GenerationDetailModule {}
