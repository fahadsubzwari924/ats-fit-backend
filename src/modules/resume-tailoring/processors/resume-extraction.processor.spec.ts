import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Job } from 'bull';
import { ResumeExtractionProcessor } from './resume-extraction.processor';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { ProfileQuestionGenerationService } from '../services/profile-question-generation.service';
import { ResumeExtractionJobData } from '../interfaces/resume-extraction.interface';
import { ResumeReadingProgressService } from '../services/resume-reading-progress.service';
import { ResumeTextReaderService } from '../services/resume-text-reader.service';
import { ResumeOwnerNameService } from '../services/resume-owner-name.service';
import { ResumeReadingError } from '../exceptions/resume-reading.error';
import {
  ResumeReadingFailureReason,
  ResumeReadingStage,
} from '../enums/resume-reading.enum';

describe('ResumeExtractionProcessor', () => {
  let processor: ResumeExtractionProcessor;
  let calls: string[];
  let isActive: boolean[];
  let progress: Record<string, jest.Mock>;
  let reader: { readText: jest.Mock; readStructure: jest.Mock };
  let update: jest.Mock;
  let generateQuestions: jest.Mock;
  let fillMissingName: jest.Mock;

  const structured = { contactInfo: { name: 'Ada Lovelace' } };

  const buildJob = (attemptsMade = 0) => {
    const job = {
      id: 'job-1',
      attemptsMade,
      opts: { attempts: 3 },
      discard: jest.fn(),
      data: {
        queueMessageId: 'qm-1',
        userId: 'user-1',
        fileName: 'cv.pdf',
        s3Url: 'https://bucket/cv.pdf',
        resumeId: 'extract-1',
        fileSize: 10,
      },
    };
    return job as unknown as Job<ResumeExtractionJobData> & {
      discard: jest.Mock;
    };
  };

  const track =
    (name: string, value?: unknown) =>
    (...args: unknown[]) => {
      calls.push(name === 'markStage' ? `stage:${args[2] as string}` : name);
      return Promise.resolve(value);
    };

  beforeEach(async () => {
    calls = [];
    isActive = [true, true];
    progress = {
      markAttemptStarted: jest.fn(track('started', {})),
      markStage: jest.fn(track('markStage', {})),
      markCompleted: jest.fn(track('completed')),
      markFinalFailure: jest.fn(track('finalFailure')),
      markSuperseded: jest.fn(track('superseded')),
    };
    reader = {
      readText: jest.fn(track('readText', 'resume text')),
      readStructure: jest.fn(track('readStructure', structured)),
    };
    update = jest.fn(track('saveContent'));
    generateQuestions = jest.fn(track('questions', 3));
    fillMissingName = jest.fn(track('fillName', true));

    const moduleRef = await Test.createTestingModule({
      providers: [
        ResumeExtractionProcessor,
        {
          provide: getRepositoryToken(ExtractedResumeContent),
          useValue: {
            update,
            findOne: jest.fn(() =>
              Promise.resolve({ id: 'extract-1', isActive: isActive.shift() }),
            ),
          },
        },
        { provide: ResumeReadingProgressService, useValue: progress },
        { provide: ResumeTextReaderService, useValue: reader },
        { provide: ResumeOwnerNameService, useValue: { fillMissingName } },
        {
          provide: ProfileQuestionGenerationService,
          useValue: { generateAndSaveProfileQuestions: generateQuestions },
        },
      ],
    }).compile();

    processor = moduleRef.get(ResumeExtractionProcessor);
  });

  it('goes through the stages in order and saves content before questions', async () => {
    await processor.handleResumeExtraction(buildJob());

    expect(calls).toEqual([
      'started',
      'readText',
      `stage:${ResumeReadingStage.FINDING_ROLES}`,
      'readStructure',
      'saveContent',
      'fillName',
      `stage:${ResumeReadingStage.SPOTTING_LINES}`,
      'questions',
      'completed',
    ]);
    expect(update).toHaveBeenCalledWith(
      { id: 'extract-1', userId: 'user-1' },
      { extractedText: 'resume text', structuredContent: structured },
    );
    expect(fillMissingName).toHaveBeenCalledWith('user-1', 'Ada Lovelace');
  });

  it('keeps the message processing when Bull will retry (KB5)', async () => {
    reader.readText.mockRejectedValue(
      new ResumeReadingError(
        ResumeReadingFailureReason.STORAGE_ERROR,
        'S3 timeout',
      ),
    );

    await expect(processor.handleResumeExtraction(buildJob(0))).rejects.toThrow(
      'S3 timeout',
    );
    expect(progress.markFinalFailure).not.toHaveBeenCalled();
  });

  it('marks the message failed with its reason on the final attempt', async () => {
    reader.readText.mockRejectedValue(
      new ResumeReadingError(
        ResumeReadingFailureReason.STORAGE_ERROR,
        'S3 timeout',
      ),
    );

    await expect(processor.handleResumeExtraction(buildJob(2))).rejects.toThrow(
      'S3 timeout',
    );
    expect(progress.markFinalFailure).toHaveBeenCalledWith(
      'qm-1',
      ResumeReadingFailureReason.STORAGE_ERROR,
      'S3 timeout',
      expect.any(Date),
    );
  });

  it('fails for good at once on an image-only PDF (no_text)', async () => {
    reader.readText.mockRejectedValue(
      new ResumeReadingError(
        ResumeReadingFailureReason.NO_TEXT,
        'no text',
        false,
      ),
    );
    const job = buildJob(0);

    await expect(processor.handleResumeExtraction(job)).rejects.toThrow();
    expect(job.discard).toHaveBeenCalled();
    expect(progress.markFinalFailure).toHaveBeenCalledWith(
      'qm-1',
      ResumeReadingFailureReason.NO_TEXT,
      'no text',
      expect.any(Date),
    );
  });

  it('a stale job stops before reading when its extract is gone', async () => {
    isActive = [false];

    await processor.handleResumeExtraction(buildJob());

    expect(calls).toEqual(['superseded']);
  });

  it('a stale job does not write when the file was replaced mid-read', async () => {
    isActive = [true, false];

    await processor.handleResumeExtraction(buildJob());

    expect(update).not.toHaveBeenCalled();
    expect(fillMissingName).not.toHaveBeenCalled();
    expect(generateQuestions).not.toHaveBeenCalled();
    expect(calls[calls.length - 1]).toBe('superseded');
  });
});
