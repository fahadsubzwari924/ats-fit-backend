import { Test } from '@nestjs/testing';
import { ResumeUploadService } from './resume-upload.service';
import { ResumeService } from '../../resume-tailoring/services/resume.service';
import { ResumeQueueService } from '../../resume-tailoring/services/resume-queue.service';
import { InternalServerErrorException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';

describe('ResumeUploadService', () => {
  const USER_ID = 'user-1';
  const file = { originalname: 'cv.pdf' } as Express.Multer.File;
  const uploaded = {
    id: 'resume-1',
    fileName: 'cv.pdf',
    s3Url: 'https://bucket.s3.us-east-1.amazonaws.com/user-1-cv.pdf',
  };

  let service: ResumeUploadService;
  let resumeService: { uploadUserResume: jest.Mock; deleteResume: jest.Mock };
  let resumeQueueService: { addResumeProcessingJob: jest.Mock };

  beforeEach(async () => {
    resumeService = {
      uploadUserResume: jest.fn().mockResolvedValue(uploaded),
      deleteResume: jest.fn().mockResolvedValue(undefined),
    };
    resumeQueueService = {
      addResumeProcessingJob: jest.fn().mockResolvedValue({
        id: 'extract-1',
        queueMessage: { status: QueueMessageStatus.QUEUED },
      }),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ResumeUploadService,
        { provide: ResumeService, useValue: resumeService },
        { provide: ResumeQueueService, useValue: resumeQueueService },
      ],
    }).compile();
    service = moduleRef.get(ResumeUploadService);
  });

  it('returns the upload with async processing info when queueing succeeds', async () => {
    await expect(service.uploadAndProcess(USER_ID, file)).resolves.toEqual({
      id: 'resume-1',
      fileName: 'cv.pdf',
      asyncProcessing: {
        processingId: 'extract-1',
        status: QueueMessageStatus.QUEUED,
        message: 'Resume processing initiated',
      },
    });
  });

  it('never sends the storage URL of the private file to the client', async () => {
    const response = await service.uploadAndProcess(USER_ID, file);

    expect(response).not.toHaveProperty('s3Url');
    expect(JSON.stringify(response)).not.toContain('amazonaws');
  });

  it('rolls back the upload and fails when queueing fails', async () => {
    resumeQueueService.addResumeProcessingJob.mockRejectedValue(
      new Error('Redis down'),
    );

    const attempt = service.uploadAndProcess(USER_ID, file);

    await expect(attempt).rejects.toBeInstanceOf(InternalServerErrorException);
    await expect(attempt).rejects.toMatchObject({
      response: {
        errorCode: ERROR_CODES.RESUME_PROCESSING_START_FAILED,
      },
    });
    expect(resumeService.deleteResume).toHaveBeenCalledWith('resume-1');
  });

  it('still reports the failure when the rollback itself fails', async () => {
    resumeQueueService.addResumeProcessingJob.mockRejectedValue(
      new Error('Redis down'),
    );
    resumeService.deleteResume.mockRejectedValue(new Error('S3 down'));

    await expect(
      service.uploadAndProcess(USER_ID, file),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
  });
});
