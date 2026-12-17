/**
 * An uploaded resume file as clients see it (`uploadedResumes` of `GET /users/me`).
 * Never carries the storage location: download through
 * `GET /users/resumes/active/download`.
 */
export interface UploadedResumeSummary {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
