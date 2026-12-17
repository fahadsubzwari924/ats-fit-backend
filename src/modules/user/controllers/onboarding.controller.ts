import { Body, Controller, Patch, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt.guard';
import { RequestWithUserContext } from '../../../shared/interfaces/request-user.interface';
import { OnboardingProgressService } from '../services/onboarding-progress.service';
import { UpdateOnboardingStepDto } from '../dtos/update-onboarding-step.dto';
import { UserMeResponseDto } from '../dtos/user-me-response.dto';

/** The current user's place in onboarding. */
@ApiTags('Users')
@Controller('users/onboarding')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class OnboardingController {
  constructor(
    private readonly onboardingProgressService: OnboardingProgressService,
  ) {}

  @Patch()
  @ApiOperation({
    summary: 'Save the onboarding step the user is on',
    description:
      'Steps: upload → reading → review → numbers → ready → done. Moving to `numbers` ("Looks right") or later sets onboarding_completed = true and needs an active resume (409 ERR_ONBOARDING_RESUME_REQUIRED otherwise). ' +
      'Inside Setup (upload, reading, review) the step may also go back; from `numbers` on it only moves forward and `done` is final. ' +
      'A refused or repeated move is not an error: the response carries the step actually stored (`onboardingStep`).',
  })
  @ApiResponse({ status: 200, description: 'The /users/me payload' })
  @ApiResponse({ status: 400, description: 'Unknown step' })
  @ApiResponse({
    status: 409,
    description: 'ERR_ONBOARDING_RESUME_REQUIRED: no active resume',
  })
  updateOnboardingStep(
    @Req() request: RequestWithUserContext,
    @Body() dto: UpdateOnboardingStepDto,
  ): Promise<UserMeResponseDto> {
    return this.onboardingProgressService.moveToStep(
      request.userContext.userId,
      dto.step,
    );
  }

  @Patch('complete')
  @ApiOperation({
    summary: 'Finish onboarding (legacy)',
    description:
      'Sets onboarding_completed = true and the step to `done`. Needs an active resume (409 ERR_ONBOARDING_RESUME_REQUIRED otherwise). Prefer PATCH /users/onboarding.',
  })
  @ApiResponse({ status: 200, description: 'The /users/me payload' })
  @ApiResponse({
    status: 409,
    description: 'ERR_ONBOARDING_RESUME_REQUIRED: no active resume',
  })
  completeOnboarding(
    @Req() request: RequestWithUserContext,
  ): Promise<UserMeResponseDto> {
    return this.onboardingProgressService.completeOnboarding(
      request.userContext.userId,
    );
  }
}
