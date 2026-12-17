/**
 * Response of POST /users/upload-resume. No storage URL: the file is
 * private; download it via GET /users/resumes/active/download.
 */
export interface UploadedResumeResult {
  id: string;
  fileName: string;
  asyncProcessing: {
    processingId: string;
    status: string;
    message: string;
  };
}
