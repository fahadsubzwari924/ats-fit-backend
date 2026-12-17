import { IFeatureUsage } from '../../../shared/interfaces/feature-usage.interface';
import { UserPlan, UserType } from '../../../database/entities/user.entity';
import { PlanSource } from '../../../shared/enums/plan-source.enum';
import { SignInMethod } from '../enums/sign-in-method.enum';
import { FeatureCredit } from '../interfaces/account-plan.interface';
import { UploadedResumeSummary } from '../interfaces/uploaded-resume.interface';
import { OnboardingStep } from '../../../shared/enums/onboarding-step.enum';

export class UserMeResponseDto {
  id: string;
  /** Null when the user signed up without a name and none was set since. */
  full_name: string | null;
  email: string;
  plan: UserPlan;
  isPremium: boolean;
  user_type: UserType;
  is_active: boolean;
  /** True once the user confirmed their resume ("Looks right"). */
  onboarding_completed: boolean;
  /** The onboarding screen to resume at; `done` when onboarding is finished. */
  onboardingStep: OnboardingStep;
  /** When the account accepted the terms; null for accounts made before this was recorded. */
  termsAcceptedAt: Date | null;
  /** The terms version accepted at signup; null for older accounts. */
  termsVersion: string | null;
  created_at: Date;
  updated_at: Date;
  featureUsage: IFeatureUsage[];
  /** The active file only; no storage URL (download via /users/resumes/active/download). */
  uploadedResumes: UploadedResumeSummary[];
  signInMethod: SignInMethod;
  planSource: PlanSource;
  betaEndsOn: Date | null;
  /** 00:00 UTC on the 1st of next month: credits are counted per calendar month. */
  creditsResetOn: Date;
  credits: FeatureCredit[];
}
