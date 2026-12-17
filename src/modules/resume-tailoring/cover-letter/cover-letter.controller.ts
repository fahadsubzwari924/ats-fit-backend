import {
  Body,
  Controller,
  Get,
  Headers,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { JwtAuthGuard } from '../../auth/jwt.guard';
import { TransformUserContext } from '../../../shared/decorators/transform-user-context.decorator';
import { BadRequestException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { RequestWithUserContext } from '../../../shared/interfaces/request-user.interface';
import { GenerateCoverLetterDto } from '../dtos/generate-cover-letter.dto';
import { UpdateCoverLetterDto } from './dto/update-cover-letter.dto';
import {
  COVER_LETTER_IF_MATCH_HEADER,
  COVER_LETTER_MESSAGES,
} from './constants/cover-letter.constants';
import { CoverLetterStatus } from './enums/cover-letter-status.enum';
import type { SignedInUserContext } from './interfaces/cover-letter-state.interface';
import type {
  CoverLetterReadyView,
  CoverLetterView,
} from './interfaces/cover-letter-view.interface';
import { letterEtag, readLetterVersion } from './utils/letter-version.util';
import { CoverLetterWritingService } from './services/cover-letter-writing.service';
import { CoverLetterViewService } from './services/cover-letter-view.service';
import { CoverLetterEditingService } from './services/cover-letter-editing.service';
import { CoverLetterDownloadService } from './services/cover-letter-download.service';

/** A tailored resume's cover letter: write, read, edit, download (L1–L4). */
@ApiTags('Resume Tailoring')
@Controller('resume-tailoring/cover-letter')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class CoverLetterController {
  constructor(
    private readonly writing: CoverLetterWritingService,
    private readonly views: CoverLetterViewService,
    private readonly editing: CoverLetterEditingService,
    private readonly downloads: CoverLetterDownloadService,
  ) {}

  @Post()
  @TransformUserContext()
  @ApiOperation({
    summary:
      'Write the letter of a tailored resume (once; a repeat returns it without a credit)',
  })
  @ApiResponse({ status: 200, description: 'The letter (ready)' })
  @ApiResponse({ status: 202, description: '{status: writing, startedAt}' })
  @ApiResponse({ status: 403, description: 'Out of cover letters this month' })
  @ApiResponse({ status: 404, description: 'Not your generation' })
  async write(
    @Body() dto: GenerateCoverLetterDto,
    @Req() req: RequestWithUserContext,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CoverLetterView> {
    const view = await this.writing.write(
      dto.resumeGenerationId,
      this.userContextOf(req),
    );
    return this.withStatus(res, view);
  }

  @Get(':generationId')
  @TransformUserContext()
  @ApiOperation({ summary: 'The letter, or its writing state (no credit)' })
  @ApiResponse({ status: 200, description: 'Ready, writing or failed' })
  @ApiResponse({ status: 404, description: 'No letter, or not yours' })
  async get(
    @Param('generationId', ParseUUIDPipe) generationId: string,
    @Req() req: RequestWithUserContext,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CoverLetterView> {
    const view = await this.views.getView(
      generationId,
      this.userContextOf(req).userId,
    );
    if (view.status === CoverLetterStatus.READY) {
      res.setHeader('ETag', letterEtag(view.version));
    }
    return view;
  }

  @Patch(':generationId')
  @TransformUserContext()
  @ApiOperation({ summary: 'Save edits to the letter (no credit)' })
  @ApiHeader({ name: 'If-Match', required: false })
  @ApiResponse({ status: 200, description: 'The saved letter' })
  @ApiResponse({ status: 409, description: 'Stale version' })
  async edit(
    @Param('generationId', ParseUUIDPipe) generationId: string,
    @Body() dto: UpdateCoverLetterDto,
    @Headers(COVER_LETTER_IF_MATCH_HEADER) ifMatch: string | undefined,
    @Req() req: RequestWithUserContext,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CoverLetterReadyView> {
    const version = readLetterVersion(dto.version, ifMatch);
    if (version === null) {
      throw new BadRequestException(
        COVER_LETTER_MESSAGES.versionRequired,
        ERROR_CODES.COVER_LETTER_VERSION_REQUIRED,
      );
    }
    const { version: _ignored, ...edit } = dto;
    const view = await this.editing.edit(
      generationId,
      this.userContextOf(req).userId,
      edit,
      version,
    );
    res.setHeader('ETag', letterEtag(view.version));
    return view;
  }

  @Get(':generationId/download')
  @TransformUserContext()
  @ApiOperation({ summary: 'The current letter as a PDF (no credit)' })
  async download(
    @Param('generationId', ParseUUIDPipe) generationId: string,
    @Req() req: RequestWithUserContext,
    @Res({ passthrough: false }) res: Response,
  ): Promise<void> {
    const { buffer, filename } = await this.downloads.download(
      generationId,
      this.userContextOf(req).userId,
    );
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length.toString(),
      'X-Filename': filename,
    });
    res.end(buffer);
  }

  private withStatus(res: Response, view: CoverLetterView): CoverLetterView {
    res.status(
      view.status === CoverLetterStatus.WRITING
        ? HttpStatus.ACCEPTED
        : HttpStatus.OK,
    );
    return view;
  }

  private userContextOf(req: RequestWithUserContext): SignedInUserContext {
    const userContext = req.userContext;
    if (!userContext?.userId) {
      throw new BadRequestException(
        'Authentication required',
        ERROR_CODES.AUTH_REQUIRED,
      );
    }
    return userContext as SignedInUserContext;
  }
}
