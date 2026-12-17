import {
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/jwt.guard';
import { TransformUserContext } from '../../../../shared/decorators/transform-user-context.decorator';
import { RequestWithUserContext } from '../../../../shared/interfaces/request-user.interface';
import { BadRequestException } from '../../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../../shared/constants/error-codes';
import { GenerationDetailService } from '../services/generation-detail.service';
import type { GenerationDetail } from '../interfaces/generation-detail.interface';

/** A malformed id is "not found", like someone else's. */
const GENERATION_ID_PIPE = new ParseUUIDPipe({
  errorHttpStatusCode: HttpStatus.NOT_FOUND,
});

@ApiTags('Resume Tailoring')
@Controller('resume-tailoring/generations')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class GenerationDetailController {
  constructor(private readonly detailService: GenerationDetailService) {}

  /** J5: the tailored resume with one list of changes. */
  @Get(':id')
  @TransformUserContext()
  getGeneration(
    @Param('id', GENERATION_ID_PIPE) generationId: string,
    @Req() request: RequestWithUserContext,
  ): Promise<GenerationDetail> {
    return this.detailService.getDetail(generationId, this.userIdOf(request));
  }

  private userIdOf(request: RequestWithUserContext): string {
    const userId = request.userContext?.userId;
    if (!userId) {
      throw new BadRequestException(
        'Authentication required',
        ERROR_CODES.AUTH_REQUIRED,
      );
    }
    return userId;
  }
}
