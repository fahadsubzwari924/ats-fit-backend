import { IFeatureUsage } from '../../../shared/interfaces/feature-usage.interface';
import { UserPlan, UserType } from '../../../database/entities/user.entity';
import { PlanSource } from '../../../shared/enums/plan-source.enum';
import { SignInMethod } from '../enums/sign-in-method.enum';
import { FeatureCredit } from '../interfaces/account-plan.interface';
import { UploadedResumeSummary } from '../interfaces/uploaded-resume.interface';

export class UserMeResponseDto {
  id: string;
  full_name: string;
  email: string;
  plan: UserPlan;
  isPremium: boolean;
  user_type: UserType;
  is_active: boolean;
  onboarding_completed: boolean;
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
