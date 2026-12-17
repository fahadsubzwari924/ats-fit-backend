import * as pdf from 'pdf-parse';
import { FileUtil } from '../../../shared/utils/file.util';
import { ResumeFileFacts } from '../interfaces/resume-file-facts.interface';

/** Only the first page's text is rendered: the page count needs no more. */
const PAGES_TO_RENDER = 1;

/**
 * Content hash (to refuse re-uploading the very same file) and page count
 * of an uploaded PDF. Never throws: an unreadable PDF has no page count, and
 * the read itself reports why it can't be read.
 */
export async function readResumeFileFacts(
  file: Buffer,
): Promise<ResumeFileFacts> {
  const contentHash = FileUtil.generateFileHash(file);
  try {
    const parsed = await pdf(file, { max: PAGES_TO_RENDER });
    const pageCount = Number(parsed?.numpages);
    return {
      contentHash,
      pageCount:
        Number.isInteger(pageCount) && pageCount > 0 ? pageCount : null,
    };
  } catch {
    return { contentHash, pageCount: null };
  }
}
