import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
  ManyToOne,
  CreateDateColumn,
  Index,
  JoinColumn,
} from 'typeorm';
import { User } from './user.entity';
import { ResumeTemplate } from './resume-templates.entity';
import { JobApplication } from './job-application.entity';
import type { JobRelevanceResult } from '../../modules/job-relevance/interfaces/job-relevance.interface';
import type {
  CoverLetterContent,
  CoverLetterResult,
} from '../../modules/resume-tailoring/interfaces/cover-letter.interface';
import { CoverLetterStatus } from '../../modules/resume-tailoring/cover-letter/enums/cover-letter-status.enum';
import type { ChangeDecisions } from '../../modules/resume-tailoring/generation-detail/interfaces/change-decision.interface';

@Entity({ name: 'resume_generations' })
@Index('IDX_resume_generations_job_application_created', [
  'job_application_id',
  'created_at',
])
export class ResumeGeneration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  user_id: string;

  @Column()
  file_path: string;

  @Column('text')
  original_content: string;

  @Column('jsonb')
  tailored_content: any;

  @Column({ nullable: true })
  template_id: string;

  @Column({ nullable: true })
  job_description: string;

  @Column({ nullable: true })
  company_name: string;

  @Column({ nullable: true })
  job_position: string;

  @Column('jsonb', { nullable: true })
  analysis: any;

  @Column({ nullable: true })
  keywords_added: number;

  @Column({ nullable: true })
  sections_optimized: number;

  @Column({ nullable: true })
  achievements_quantified: number;

  @Column('float', { nullable: true })
  optimization_confidence: number;

  @Column({ name: 'ats_checks_passed', type: 'int', nullable: true })
  atsChecksPassed: number;

  @Column({ name: 'ats_checks_total', type: 'int', nullable: true })
  atsChecksTotal: number;

  @Column({ name: 'bullets_quantified_before', type: 'int', nullable: true })
  bulletsQuantifiedBefore: number;

  @Column({ name: 'bullets_quantified_after', type: 'int', nullable: true })
  bulletsQuantifiedAfter: number;

  @Column({ name: 'match_score_before', type: 'float', nullable: true })
  matchScoreBefore: number;

  @Column({ name: 'match_score_after', type: 'float', nullable: true })
  matchScoreAfter: number;

  @Column({ nullable: true })
  pdf_s3_key: string;

  /** Pages of the stored PDF; set when it is (re-)rendered (J9). */
  @Column({ name: 'page_count', type: 'int', nullable: true })
  page_count: number | null;

  /**
   * The user's accept / revert / edit per change id (J6); null when none.
   * `tailored_content` and `pdf_s3_key` stay the AI's version.
   */
  @Column('jsonb', { name: 'change_decisions', nullable: true })
  change_decisions: ChangeDecisions | null;

  /**
   * PDF of the content with the decisions applied; null when it equals the
   * AI's. Not loaded unless selected, so whole-row reads can't leak it.
   */
  @Column({
    name: 'effective_pdf_s3_key',
    type: 'varchar',
    length: 500,
    nullable: true,
    select: false,
  })
  effective_pdf_s3_key: string | null;

  /** Pages of the effective PDF. */
  @Column({ name: 'effective_page_count', type: 'int', nullable: true })
  effective_page_count: number | null;

  /**
   * Match score of the user's version (J6); null when there is none. Shown
   * instead of `match_score_after` wherever "after" is shown.
   */
  @Column({
    name: 'effective_match_score_after',
    type: 'float',
    nullable: true,
  })
  effectiveMatchScoreAfter: number | null;

  /** +1 per saved decision or reset; PATCH must send it (J6). */
  @Column({ name: 'decisions_version', type: 'int', default: 0 })
  decisions_version: number;

  /** First download of the tailored PDF (Q16: "ready" from that day). */
  @Column({ name: 'pdf_downloaded_at', type: 'timestamptz', nullable: true })
  pdf_downloaded_at: Date | null;

  @Column('jsonb', { nullable: true })
  job_analysis: any;

  @Column('jsonb', { nullable: true })
  candidate_content: any;

  @Column('jsonb', { nullable: true })
  changes_diff: any;

  /** The letter as written; edits never change it (L1). */
  @Column('jsonb', { nullable: true })
  cover_letter: CoverLetterResult | null;

  /** The user's saved edit of the letter; null when unedited (L1). */
  @Column('jsonb', { name: 'cover_letter_edited', nullable: true })
  cover_letter_edited: CoverLetterContent | null;

  /** none → writing → ready | failed (L2). */
  @Column({
    name: 'cover_letter_status',
    type: 'varchar',
    length: 16,
    default: CoverLetterStatus.NONE,
  })
  cover_letter_status: CoverLetterStatus;

  /** When the current (or last) write started; also its claim token. */
  @Column({
    name: 'cover_letter_started_at',
    type: 'timestamptz',
    nullable: true,
  })
  cover_letter_started_at: Date | null;

  @Column({
    name: 'cover_letter_generated_at',
    type: 'timestamptz',
    nullable: true,
  })
  cover_letter_generated_at: Date | null;

  @Column({
    name: 'cover_letter_edited_at',
    type: 'timestamptz',
    nullable: true,
  })
  cover_letter_edited_at: Date | null;

  /** 1 when written, +1 per saved edit; PATCH must send it (L1). */
  @Column({ name: 'cover_letter_version', type: 'int', default: 0 })
  cover_letter_version: number;

  /** First download of the letter PDF (Q16: "ready" from that day). */
  @Column({
    name: 'cover_letter_downloaded_at',
    type: 'timestamptz',
    nullable: true,
  })
  cover_letter_downloaded_at: Date | null;

  @Column({ name: 'prompt_version', nullable: true, length: 16 })
  prompt_version: string | null;

  @Column({ name: 'pre_generation_relevance', type: 'jsonb', nullable: true })
  preGenerationRelevance: JobRelevanceResult | null;

  /** The job this generation was made for; many generations per job. */
  @Column({ type: 'uuid', nullable: true })
  job_application_id: string | null;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => User, { nullable: true })
  user: User;

  @ManyToOne(() => ResumeTemplate, { nullable: true })
  template: ResumeTemplate;

  @ManyToOne(() => JobApplication, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'job_application_id',
    foreignKeyConstraintName: 'FK_resume_generations_job_application_id',
  })
  job_application: JobApplication | null;
}
