import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Service } from '../../../shared/modules/external/services/s3.service';
import { AwsConfigKeys } from '../../../shared/enums/aws-configuration-key.enum';
import { TailoredResumePdfStorageService } from '../../resume-tailoring/services/tailored-resume-pdf-storage.service';
import { ErasedAccountFiles } from '../interfaces/user-erasure.interface';
import { StoredObject } from '../interfaces/stored-object.interface';

/**
 * Deletes a deleted account's files from S3: uploaded resumes and tailored
 * PDFs. Best effort, after the database commit: a file that can't be
 * deleted is counted and logged (never its key), and the deletion still
 * succeeds. Cover letters are rendered on request and never stored.
 */
@Injectable()
export class AccountFilePurgeService {
  private readonly logger = new Logger(AccountFilePurgeService.name);

  constructor(
    private readonly s3Service: S3Service,
    private readonly configService: ConfigService,
    private readonly tailoredPdfStorage: TailoredResumePdfStorageService,
  ) {}

  async purgeFiles(userId: string, files: ErasedAccountFiles): Promise<void> {
    const objects = [
      ...this.uploadedResumeObjects(files.uploadedResumeUrls),
      ...this.tailoredPdfObjects(files.tailoredPdfKeys),
    ];
    const outcomes = await Promise.allSettled(
      objects.map((object) =>
        this.s3Service.deleteObject({ ...object, isKeyLogged: false }),
      ),
    );
    const failed = outcomes.filter((o) => o.status === 'rejected').length;
    const unresolved =
      files.uploadedResumeUrls.length +
      files.tailoredPdfKeys.length -
      objects.length;

    const summary = JSON.stringify({
      event: 'user_erasure.files_purged',
      userId,
      deleted: objects.length - failed,
      failed,
      unresolved,
    });
    if (failed || unresolved) {
      this.logger.warn(summary);
    } else {
      this.logger.log(summary);
    }
  }

  private uploadedResumeObjects(urls: string[]): StoredObject[] {
    const bucketName = this.configService.get<string>(
      AwsConfigKeys.AWS_S3_CANDIDATES_RESUMES_BUCKET,
    );
    if (!bucketName) return [];
    return urls.flatMap((url) => {
      try {
        return [{ bucketName, key: this.s3Service.extractS3KeyFromUrl(url) }];
      } catch {
        return [];
      }
    });
  }

  private tailoredPdfObjects(keys: string[]): StoredObject[] {
    const bucketName = this.tailoredPdfStorage.getBucketForTailoredPdfs();
    if (!bucketName) return [];
    return keys.map((key) => ({ bucketName, key }));
  }
}
