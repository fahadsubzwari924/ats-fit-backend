import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { JobApplication } from './job-application.entity';

/** "Add an update": a dated free-text event on a job's timeline (T5, Q14). */
@Entity({ name: 'job_application_events' })
@Index('IDX_job_application_events_job_occurred', [
  'job_application_id',
  'occurred_at',
])
export class JobApplicationEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  job_application_id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'timestamptz' })
  occurred_at: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @ManyToOne(() => JobApplication, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'job_application_id',
    foreignKeyConstraintName: 'FK_job_application_events_job_application_id',
  })
  job_application: JobApplication;
}
