import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ResumeGeneration } from './resume-generations.entity';
import { Resume } from './resume.entity';
import { UserSubscription } from './user-subscription.entity';
import { PasswordResetToken } from './password-reset-token.entity';
import { OnboardingStep } from '../../shared/enums/onboarding-step.enum';

export enum UserPlan {
  FREEMIUM = 'freemium',
  PREMIUM = 'premium',
}

export enum UserType {
  REGISTERED = 'registered',
}

export enum RegistrationType {
  GENERAL = 'general',
  GOOGLE = 'google',
}

@Entity({ name: 'users' })
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Optional at signup; Google sign-in fills it from the Google profile. */
  @Column({ type: 'varchar', nullable: true })
  full_name: string | null;

  @Column({ unique: true })
  email: string;

  @Column()
  password: string;

  /**
   * When the password last changed (a reset). Tokens issued before it are
   * rejected, which signs out every other device. NULL: never changed.
   */
  @Column({ type: 'timestamptz', nullable: true })
  password_changed_at: Date | null;

  @Column({
    type: 'enum',
    enum: UserPlan,
    default: UserPlan.FREEMIUM,
  })
  plan: UserPlan;

  @Column({
    type: 'enum',
    enum: UserType,
    default: UserType.REGISTERED,
  })
  user_type: UserType;

  @Column({
    type: 'enum',
    enum: RegistrationType,
    default: RegistrationType.GENERAL,
  })
  registration_type: RegistrationType;

  @Column({ type: 'jsonb', nullable: true })
  oauth_provider_data: Record<string, any>;

  @Column({ nullable: true })
  ip_address: string; // For rate limiting

  @Column({ nullable: true })
  user_agent: string; // For additional tracking

  @Column({ default: true })
  is_active: boolean;

  /** True once the user confirms their resume ("Looks right"). */
  @Column({ default: false })
  onboarding_completed: boolean;

  @Column({
    type: 'enum',
    enum: OnboardingStep,
    enumName: 'users_onboarding_step_enum',
    default: OnboardingStep.UPLOAD,
  })
  onboarding_step: OnboardingStep;

  @Column({ type: 'timestamptz', nullable: true })
  onboarding_completed_at: Date | null;

  /** When the account accepted the terms (at signup); NULL for older accounts. */
  @Column({ type: 'timestamptz', nullable: true })
  terms_accepted_at: Date | null;

  /** `TERMS_VERSION` accepted at signup; NULL for older accounts. */
  @Column({ type: 'varchar', nullable: true })
  terms_version: string | null;

  @Column({ default: false })
  is_beta_user: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  beta_access_until: Date | null;

  @Column({ default: false })
  founding_rate_locked: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => ResumeGeneration, (resume) => resume.user)
  resumes: ResumeGeneration[];

  @OneToMany(() => Resume, (resume) => resume.user, { cascade: true })
  uploadedResumes: Resume[];

  @OneToMany(() => UserSubscription, (subscription) => subscription.user)
  subscriptions: UserSubscription[];

  @OneToMany(() => PasswordResetToken, (token) => token.user)
  passwordResetTokens: PasswordResetToken[];
}
