import { Resume } from '../../../database/entities/resume.entity';
import { UploadedResumeSummary } from '../interfaces/uploaded-resume.interface';

/** Client view of an uploaded file: everything but where it is stored. */
export function toUploadedResumeSummary(resume: Resume): UploadedResumeSummary {
  return {
    id: resume.id,
    fileName: resume.fileName,
    fileSize: resume.fileSize,
    mimeType: resume.mimeType,
    isActive: resume.isActive,
    createdAt: resume.createdAt,
    updatedAt: resume.updatedAt,
  };
}
