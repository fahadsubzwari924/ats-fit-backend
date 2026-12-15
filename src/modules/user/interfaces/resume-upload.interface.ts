/** Response of POST /users/upload-resume. */
export interface UploadedResumeResult {
  id: string;
  fileName: string;
  s3Url: string;
  asyncProcessing: {
    processingId: string;
    status: string;
    message: string;
  };
}
