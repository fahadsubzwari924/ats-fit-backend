import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { EnrichedResumeProfile } from '../../../database/entities/enriched-resume-profile.entity';
import { TailoringQuestion } from '../../../database/entities/tailoring-session.entity';
import { Resume } from '../../../database/entities/resume.entity';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';
import {
  Skills,
  TailoredContent,
} from '../../resume-tailoring/interfaces/resume-extracted-keywords.interface';
import { ResumeReadingStage } from '../../resume-tailoring/enums/resume-reading.enum';
import { ResumeReadingMetadata } from '../../resume-tailoring/interfaces/resume-reading.interface';
import { ResumePaperReadingState } from '../enums/resume-paper.enum';
import {
  ResumePaper,
  ResumePaperEnrichment,
  ResumePaperFile,
  ResumePaperQuestionCounts,
  ResumePaperReading,
  ResumePaperStage,
} from '../interfaces/resume-paper.interface';
import { toPaperExperience } from './resume-paper-experience.mapper';
import { toPaperContact } from './resume-paper-contact.mapper';

const textOrNull = (value: string | null | undefined): string | null =>
  value?.trim() ? value.trim() : null;

/** Where the read of this extract is; `done` once the paper is filled in. */
export function toPaperStage(
  extract: ExtractedResumeContent,
): ResumePaperStage {
  const message = extract.queueMessage;
  switch (message?.status) {
    case QueueMessageStatus.COMPLETED:
      return ResumeReadingStage.DONE;
    case QueueMessageStatus.FAILED:
      return ResumePaperReadingState.FAILED;
    case QueueMessageStatus.PROCESSING:
    case QueueMessageStatus.RETRYING: {
      const stage = (message.metadata as ResumeReadingMetadata)?.stage;
      return stage && stage !== ResumeReadingStage.DONE
        ? stage
        : ResumeReadingStage.READING_FILE;
    }
    default:
      return ResumePaperReadingState.QUEUED;
  }
}

/** File facts only: no storage URL, no text. */
export function toPaperFile(
  extract: ExtractedResumeContent,
  file: Resume | null,
): ResumePaperFile {
  return {
    extractId: extract.id,
    fileName: file?.fileName ?? extract.originalFileName,
    fileSizeBytes: file?.fileSize ?? extract.fileSize,
    pageCount: file?.pageCount ?? null,
    uploadedAt: file?.createdAt ?? extract.createdAt,
  };
}

export function countQuestions(
  questions: TailoringQuestion[],
): ResumePaperQuestionCounts {
  const withAnswer = questions.filter(
    (q) => q.isAnswered && !!q.userResponse?.trim(),
  ).length;
  const skipped = questions.filter((q) => q.isSkipped).length;
  return {
    total: questions.length,
    withAnswer,
    skipped,
    unanswered: questions.length - withAnswer - skipped,
  };
}

export function flattenSkills(skills: Skills | undefined): string[] {
  const all = Object.values(skills ?? {}).flatMap((group: unknown) =>
    Array.isArray(group) ? (group as unknown[]) : [],
  );
  return [
    ...new Set(
      all
        .filter((skill): skill is string => typeof skill === 'string')
        .map((skill) => skill.trim())
        .filter(Boolean),
    ),
  ];
}

/** The filled-in paper of a finished read. */
export function toResumePaper(
  reading: ResumePaperReading,
  extract: ExtractedResumeContent,
  questions: TailoringQuestion[],
  enrichedProfile: EnrichedResumeProfile | null,
  enrichment: ResumePaperEnrichment,
): ResumePaper {
  const content: TailoredContent = extract.structuredContent;
  return {
    ...reading,
    contact: toPaperContact(content.contactInfo, content.title),
    summary: textOrNull(content.summary),
    experience: toPaperExperience(
      content.experience ?? [],
      enrichedProfile?.enrichedContent?.experience,
      questions,
    ),
    skills: {
      flat: flattenSkills(content.skills),
      grouped: content.skills ?? ({} as Skills),
    },
    education: content.education ?? [],
    certifications: content.certifications ?? [],
    questions: countQuestions(questions),
    questionsStatus: extract.questionsStatus ?? null,
    enrichment,
  };
}
