import { IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { OnboardingStep } from '../../../shared/enums/onboarding-step.enum';

export class UpdateOnboardingStepDto {
  @ApiProperty({ enum: OnboardingStep, example: OnboardingStep.NUMBERS })
  @IsEnum(OnboardingStep, {
    message: `step must be one of: ${Object.values(OnboardingStep).join(', ')}`,
  })
  step: OnboardingStep;
}
