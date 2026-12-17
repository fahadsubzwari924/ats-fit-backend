import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt.guard';
import { RequestWithUserContext } from '../../../shared/interfaces/request-user.interface';
import { JobApplicationNoteService } from '../services/job-application-note.service';
import {
  JobApplicationNoteBodyDto,
  JobApplicationNoteListResponseDto,
  JobApplicationNoteResponseDto,
} from '../dtos/job-application-note.dto';

@ApiTags('Job Applications')
@Controller('job-applications/:id/notes')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiParam({ name: 'id', format: 'uuid' })
@ApiResponse({ status: 404, description: 'Job application or note not found' })
export class JobApplicationNoteController {
  constructor(private readonly noteService: JobApplicationNoteService) {}

  @Get()
  @ApiOperation({ summary: "A job's notes, newest first" })
  @ApiResponse({ status: 200, type: JobApplicationNoteListResponseDto })
  async list(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: RequestWithUserContext,
  ): Promise<JobApplicationNoteListResponseDto> {
    return this.noteService.listNotes(id, request.userContext.userId);
  }

  @Post()
  @ApiOperation({ summary: 'Add a dated note' })
  @ApiResponse({ status: 201, type: JobApplicationNoteResponseDto })
  async add(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: JobApplicationNoteBodyDto,
    @Req() request: RequestWithUserContext,
  ): Promise<JobApplicationNoteResponseDto> {
    return this.noteService.addNote(id, request.userContext.userId, dto.body);
  }

  @Put(':noteId')
  @ApiOperation({ summary: 'Edit a note (keeps its date)' })
  @ApiResponse({ status: 200, type: JobApplicationNoteResponseDto })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('noteId', ParseUUIDPipe) noteId: string,
    @Body() dto: JobApplicationNoteBodyDto,
    @Req() request: RequestWithUserContext,
  ): Promise<JobApplicationNoteResponseDto> {
    return this.noteService.updateNote(
      id,
      noteId,
      request.userContext.userId,
      dto.body,
    );
  }

  @Delete(':noteId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a note' })
  async delete(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('noteId', ParseUUIDPipe) noteId: string,
    @Req() request: RequestWithUserContext,
  ): Promise<void> {
    await this.noteService.deleteNote(id, noteId, request.userContext.userId);
  }
}
