import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  MessageEvent,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  Sse,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { Observable } from 'rxjs';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt.guard';
import { TransformUserContext } from '../../../shared/decorators/transform-user-context.decorator';
import { RequestWithUserContext } from '../../../shared/interfaces/request-user.interface';
import { JOB_RELEVANCE_CONSTANTS } from '../../job-relevance/constants/job-relevance.constants';
import { BatchJobRetryResponseDto } from '../dtos/batch-job-retry.dto';
import { BatchSnapshotV2Dto } from './dto/batch-status-v2.dto';
import { CreateTailoringRunDto } from './dto/create-tailoring-run.dto';
import { TailoringRunListQueryDto } from './dto/tailoring-run-list-query.dto';
import {
  TailoringRunCreatedDto,
  TailoringRunTrayListDto,
} from './dto/tailoring-run-response.dto';
import { TailoringRunsService } from './tailoring-runs.service';
import { TailoringRunTrayService } from './tailoring-run-tray.service';
import { TailoringRunStreamService } from './tailoring-run-stream.service';
import { trayWindowMs } from './utils/tray-window.util';
import type { SnapshotEvent } from './interfaces/batch-sse-event.interface';
import type { TrayList } from './interfaces/tailoring-run-tray.interface';
import type { UserContext as AuthUserContext } from '../../auth/types/user-context.type';
import { BadRequestException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';

/**
 * Tailoring as a background run (J4): 1 job on Free, up to 3 on Pro, with
 * named stages, a per-user event stream and a tray list. Batch v2 and the
 * synchronous `/generate` keep working beside it.
 */
@ApiTags('Resume Tailoring (Runs)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('resume-tailoring/runs')
export class TailoringRunsController {
  constructor(
    private readonly runsService: TailoringRunsService,
    private readonly trayService: TailoringRunTrayService,
    private readonly streamService: TailoringRunStreamService,
  ) {}

  @Post()
  @TransformUserContext()
  @ApiOperation({ summary: 'Start tailoring 1–3 jobs in the background' })
  @ApiResponse({ status: 202, type: TailoringRunCreatedDto })
  @ApiResponse({ status: 200, description: 'Low-fit warning; nothing queued' })
  @ApiResponse({ status: 403, description: 'Needs Pro, or out of credits' })
  @ApiResponse({ status: 404, description: 'A jobApplicationId is not yours' })
  async create(
    @Body() dto: CreateTailoringRunDto,
    @Req() req: RequestWithUserContext,
    @Res({ passthrough: true }) res: Response,
  ): Promise<TailoringRunCreatedDto | Record<string, unknown>> {
    const outcome = await this.runsService.createRun({
      userContext: this.userContextOf(req),
      jobs: dto.jobs,
      templateId: dto.templateId,
      acknowledgeLowFit: dto.acknowledgeLowFit ?? false,
    });
    if (outcome.kind === 'low_fit_warning') {
      res.status(HttpStatus.OK);
      return {
        type: JOB_RELEVANCE_CONSTANTS.RESPONSE_TYPES.BATCH_LOW_FIT_WARNING,
        jobs: outcome.jobs,
      };
    }
    res.status(HttpStatus.ACCEPTED);
    return { runId: outcome.runId, jobs: outcome.jobs };
  }

  @Get()
  @ApiOperation({ summary: 'Jobs tray: recent runs and resume reads' })
  @ApiResponse({ status: 200, type: TailoringRunTrayListDto })
  list(
    @Query() query: TailoringRunListQueryDto,
    @Req() req: RequestWithUserContext,
  ): Promise<TrayList> {
    return this.trayService.list(this.userIdOf(req), {
      activeOnly: query.active ?? false,
      sinceMs: trayWindowMs(query.since),
    });
  }

  /** Declared before `:runId` so `events` is never read as a run id. */
  @Sse('events')
  @ApiOperation({
    summary:
      'SSE for all your runs: snapshot, then run/job events (?access_token= allowed)',
  })
  stream(@Req() req: RequestWithUserContext): Observable<MessageEvent> {
    return this.streamService.streamFor(this.userIdOf(req));
  }

  @Get(':runId')
  @ApiOperation({ summary: 'One run (polling fallback for the stream)' })
  @ApiResponse({ status: 200, type: BatchSnapshotV2Dto })
  getRun(
    @Param('runId', ParseUUIDPipe) runId: string,
    @Req() req: RequestWithUserContext,
  ): Promise<SnapshotEvent> {
    return this.runsService.getRun(runId, this.userIdOf(req));
  }

  @Post(':id/dismiss')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Hide a run or a resume read from the tray' })
  async dismiss(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: RequestWithUserContext,
  ): Promise<void> {
    await this.runsService.dismiss(id, this.userIdOf(req));
  }

  @Delete(':runId/jobs/:jobId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a job that is still queued' })
  @ApiResponse({ status: 409, description: 'The job already started' })
  async cancelJob(
    @Param('runId', ParseUUIDPipe) runId: string,
    @Param('jobId', ParseUUIDPipe) jobId: string,
    @Req() req: RequestWithUserContext,
  ): Promise<void> {
    await this.runsService.cancelQueuedJob(runId, jobId, this.userIdOf(req));
  }

  @Post(':runId/jobs/:jobId/retry')
  @HttpCode(HttpStatus.OK)
  @TransformUserContext()
  @ApiOperation({ summary: 'Retry a failed job (checks credits again)' })
  @ApiResponse({ status: 200, type: BatchJobRetryResponseDto })
  retryJob(
    @Param('runId', ParseUUIDPipe) runId: string,
    @Param('jobId', ParseUUIDPipe) jobId: string,
    @Req() req: RequestWithUserContext,
  ): Promise<BatchJobRetryResponseDto> {
    return this.runsService.retryJob(runId, jobId, this.userContextOf(req));
  }

  private userContextOf(req: RequestWithUserContext): AuthUserContext {
    if (!req.userContext?.userId) {
      throw new BadRequestException(
        'Authentication required',
        ERROR_CODES.AUTH_REQUIRED,
      );
    }
    return req.userContext;
  }

  private userIdOf(req: RequestWithUserContext): string {
    return this.userContextOf(req).userId;
  }
}
