import type {
  Certification,
  Education,
  Skills,
} from '../../interfaces/resume-extracted-keywords.interface';
import type { ResumePaperContact } from '../../../user/interfaces/resume-paper.interface';
import type { WholeMatchScore } from '../../../../shared/interfaces/whole-match-score.interface';
import type { JobRelevanceResult } from '../../../job-relevance/interfaces/job-relevance.interface';
import type {
  GenerationDetailMissing,
  GenerationOriginalSource,
} from '../enums/generation-original-source.enum';
import type {
  GenerationChange,
  GenerationChangeCounts,
} from './generation-change.interface';
import type { GenerationDecisionSummary } from './change-decision.interface';

/** A line of the paper; `changeId` points into `changes` when it changed. */
export interface GenerationPaperLine {
  text: string;
  changeId?: string;
}

export interface GenerationPaperExperience {
  company: string;
  role: string;
  roleChangeId?: string;
  location: string | null;
  dates: string | null;
  bullets: GenerationPaperLine[];
}

/** The tailored resume as printed, with change ids on changed lines. */
export interface GenerationResumePaper {
  name: string | null;
  headline: GenerationPaperLine | null;
  contact: ResumePaperContact;
  summary: GenerationPaperLine | null;
  experience: GenerationPaperExperience[];
  skills: { flat: string[]; grouped: Skills };
  education: Education[];
  certifications: Certification[];
}

export interface GenerationKeywordCoverage {
  target: string[];
  matchedBefore: string[];
  added: string[];
  stillMissing: string[];
  /** Must-haves the fit check found nowhere in the profile, still missing. */
  locked: string[];
}

/**
 * GET /resume-tailoring/generations/:id (J5). With the user's decisions (J6)
 * `resume`, `matchScore`, `keywordCoverage` and `pageCount` describe the
 * resume they download; `changes` stays the AI's list, with a status each.
 * Never carries storage URLs.
 */
export interface GenerationDetail {
  id: string;
  jobApplicationId: string | null;
  templateId: string | null;
  createdAt: Date;
  jobPosition: string | null;
  companyName: string | null;
  pageCount: number | null;
  resume: GenerationResumePaper;
  matchScore: WholeMatchScore | null;
  fit: JobRelevanceResult | null;
  keywordCoverage: GenerationKeywordCoverage;
  changes: GenerationChange[];
  counts: GenerationChangeCounts;
  /** The user's accept / revert / edit decisions (J6). */
  decisions: GenerationDecisionSummary;
  unchangedBullets: number;
  originalSource: GenerationOriginalSource;
  /** What this (older) generation can't provide. Empty when complete. */
  missing: GenerationDetailMissing[];
}
