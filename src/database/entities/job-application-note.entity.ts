import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { JobApplication } from './job-application.entity';

/** One dated note on a job (T4); replaces the single `notes` text column. */
@Entity({ name: 'job_application_notes' })
@Index('IDX_job_application_notes_job_created', [
  'job_application_id',
  'created_at',
])
export class JobApplicationNote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  job_application_id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ type: 'text' })
  body: string;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;

  @ManyToOne(() => JobApplication, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'job_application_id',
    foreignKeyConstraintName: 'FK_job_application_notes_job_application_id',
  })
  job_application: JobApplication;
}
