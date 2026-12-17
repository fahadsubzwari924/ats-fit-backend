import type {
  Certification,
  Education,
  Skills,
} from '../../resume-tailoring/interfaces/resume-extracted-keywords.interface';
import type {
  ResumeReadingFailureReason,
  ResumeReadingStage,
} from '../../resume-tailoring/enums/resume-reading.enum';
import type {
  ResumeContactLinkLabel,
  ResumeEnrichmentStatus,
  ResumePaperReadingState,
} from '../enums/resume-paper.enum';

/** `done` means the paper below is filled in. */
export type ResumePaperStage = ResumeReadingStage | ResumePaperReadingState;

export interface ResumePaperFile {
  extractId: string;
  fileName: string;
  fileSizeBytes: number;
  /** Not stored yet (R4). */
  pageCount: number | null;
  uploadedAt: Date;
}

export interface ResumePaperBullet {
  /** Position in the role's bullets; matches the question's bullet index. */
  index: number;
  text: string;
  questionId: string | null;
  /** The question was answered or skipped. */
  answered: boolean;
  /** The user's answer; null when skipped or not answered. */
  answerText: string | null;
  /** Rewritten line once enrichment is done and passed the number check. */
  enrichedText: string | null;
}

export interface ResumePaperExperience {
  index: number;
  company: string;
  position: string;
  location: string | null;
  startDate: string | null;
  endDate: string | null;
  bullets: ResumePaperBullet[];
}

export interface ResumePaperContactLink {
  label: ResumeContactLinkLabel;
  url: string;
}

export interface ResumePaperContact {
  name: string | null;
  title: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  /** Only links the resume has, in LinkedIn, portfolio, GitHub order. */
  links: ResumePaperContactLink[];
}

export interface ResumePaperQuestionCounts {
  total: number;
  withAnswer: number;
  skipped: number;
  unanswered: number;
}

export interface ResumePaperEnrichment {
  status: ResumeEnrichmentStatus;
  version: number | null;
  lastEnrichedAt: Date | null;
}

/** While reading (or after a failed read): the stage only. */
export interface ResumePaperReading {
  file: ResumePaperFile;
  stage: ResumePaperStage;
  failureReason: ResumeReadingFailureReason | null;
}

/** GET /users/resume once the read is done. */
export interface ResumePaper extends ResumePaperReading {
  contact: ResumePaperContact;
  summary: string | null;
  experience: ResumePaperExperience[];
  skills: { flat: string[]; grouped: Skills };
  education: Education[];
  certifications: Certification[];
  questions: ResumePaperQuestionCounts;
  enrichment: ResumePaperEnrichment;
}

export type ActiveResumePaperResponse = ResumePaperReading | ResumePaper;
