import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/jwt.guard';
import { TransformUserContext } from '../../../../shared/decorators/transform-user-context.decorator';
import { RequestWithUserContext } from '../../../../shared/interfaces/request-user.interface';
import { BadRequestException } from '../../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../../shared/constants/error-codes';
import { RenderGenerationDto } from '../dto/render-generation.dto';
import { GenerationDetailService } from '../services/generation-detail.service';
import { GenerationRenderService } from '../services/generation-render.service';
import type { GenerationDetail } from '../interfaces/generation-detail.interface';
import type { GenerationRenderResult } from '../interfaces/generation-render.interface';

/** A malformed id is "not found", like someone else's. */
const GENERATION_ID_PIPE = new ParseUUIDPipe({
  errorHttpStatusCode: HttpStatus.NOT_FOUND,
});

@ApiTags('Resume Tailoring')
@Controller('resume-tailoring/generations')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class GenerationDetailController {
  constructor(
    private readonly detailService: GenerationDetailService,
    private readonly renderService: GenerationRenderService,
  ) {}

  /** J5: the tailored resume with one list of changes. */
  @Get(':id')
  @TransformUserContext()
  getGeneration(
    @Param('id', GENERATION_ID_PIPE) generationId: string,
    @Req() request: RequestWithUserContext,
  ): Promise<GenerationDetail> {
    return this.detailService.getDetail(generationId, this.userIdOf(request));
  }

  /** J9: same content, another template. No AI call, no credit. */
  @Post(':id/render')
  @HttpCode(HttpStatus.OK)
  @TransformUserContext()
  renderGeneration(
    @Param('id', GENERATION_ID_PIPE) generationId: string,
    @Body() dto: RenderGenerationDto,
    @Req() request: RequestWithUserContext,
  ): Promise<GenerationRenderResult> {
    return this.renderService.renderWithTemplate(
      generationId,
      this.userIdOf(request),
      dto.templateId,
    );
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
