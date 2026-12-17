import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { BatchTailoringRun } from './batch-tailoring-run.entity';
import { ResumeGeneration } from './resume-generations.entity';
import type { RunJobChangeCounts } from '../interfaces/run-job-change-counts.interface';
import { JobApplication } from './job-application.entity';
import { TailoringStage } from '../../modules/resume-tailoring/enums/tailoring-stage.enum';

export type BatchJobState =
  | 'queued'
  | 'analyzing'
  | 'optimizing'
  | 'finalizing'
  | 'completed'
  | 'failed'
  /** Removed from its run while still queued (J4). */
  | 'cancelled';

@Entity({ name: 'batch_tailoring_jobs' })
@Index(['batch_id', 'job_index'])
@Unique('uq_batch_job_index', ['batch_id', 'job_index'])
export class BatchTailoringJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  batch_id: string;

  @ManyToOne(() => BatchTailoringRun, (b) => b.jobs, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'batch_id' })
  batch: BatchTailoringRun;

  @Column({ type: 'int' })
  job_index: number;

  @Column({ type: 'varchar', length: 255 })
  job_position: string;

  @Column({ type: 'varchar', length: 255 })
  company_name: string;

  @Column({ type: 'text' })
  job_description: string;

  @Column({ type: 'varchar', length: 20, default: 'queued' })
  state: BatchJobState;

  /** Named pipeline step (J4); null while queued and for old rows. */
  @Column({ type: 'varchar', length: 20, nullable: true })
  stage: TailoringStage | null;

  /** When the current step, or the wait in the queue, began. */
  @Column({ type: 'timestamptz', default: () => 'now()' })
  stage_started_at: Date;

  /** Change counts from the generation's change list, set when it finishes. */
  @Column({ type: 'jsonb', nullable: true })
  change_counts: RunJobChangeCounts | null;

  @Column({ type: 'uuid', nullable: true })
  resume_generation_id: string | null;

  @ManyToOne(() => ResumeGeneration, { nullable: true })
  @JoinColumn({ name: 'resume_generation_id' })
  resume_generation: ResumeGeneration | null;

  /** Job (job_applications row) this tailoring attaches to, if any. */
  @Column({ type: 'uuid', nullable: true })
  job_application_id: string | null;

  @ManyToOne(() => JobApplication, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'job_application_id',
    foreignKeyConstraintName: 'FK_batch_tailoring_jobs_job_application_id',
  })
  job_application: JobApplication | null;

  @Column({ type: 'text', nullable: true })
  error_message: string | null;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date | null;

  @Column({ name: 'retry_count', type: 'int', default: 0 })
  retry_count: number;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;
}
