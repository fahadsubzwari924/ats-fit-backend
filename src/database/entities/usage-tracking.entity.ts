import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
  ManyToOne,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { User } from './user.entity';

export enum FeatureType {
  RESUME_GENERATION = 'resume_generation',
  JOB_APPLICATION_TRACKING = 'job_application_tracking',
  COVER_LETTER = 'cover_letter',
  RESUME_BATCH_GENERATION = 'resume_batch_generation',
  JOB_RELEVANCE_SCORE = 'job_relevance_score',
}

@Entity({ name: 'usage_tracking' })
@Index(['user_id', 'feature_type', 'month', 'year'])
@Index(['ip_address', 'feature_type', 'month', 'year'])
export class UsageTracking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  user_id: string;

  @Column({ nullable: true })
  ip_address: string;

  @Column({
    type: 'enum',
    enum: FeatureType,
  })
  feature_type: FeatureType;

  @Column()
  month: number; // 1-12

  @Column()
  year: number;

  @Column({ default: 1 })
  usage_count: number;

  @CreateDateColumn()
  created_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  last_used_at: Date;

  /**
   * Set when an upgrade to Pro reset the month's credits. The row stays as
   * history but no longer counts; new uses go to a fresh row. NULL: counts.
   */
  @Column({ type: 'timestamptz', nullable: true })
  reset_at: Date | null;

  @ManyToOne(() => User, { nullable: true })
  user: User;
}
