import {
  ANONYMISED_GATEWAY_RESPONSE,
  ERASED_INVITE_EMAIL_DOMAIN,
  PAYMENT_METADATA_PERSONAL_KEYS,
} from '../../../shared/constants/account-deletion.constants';
import { ErasureStep } from '../interfaces/user-erasure.interface';

/**
 * Account erasure, in order (`docs/specs/gdpr-readiness.md` §7). Every
 * statement takes one parameter, `$1` = the user's id, and runs in one
 * transaction after the user row is locked.
 *
 * One change to the spec's order: tailoring runs go before
 * `resume_generations`, because `batch_tailoring_jobs.resume_generation_id`
 * references a generation with NO ACTION.
 *
 * `resume_generations` and `usage_tracking` carry two user columns: the
 * written `user_id` (varchar, no FK) and the unused `"userId"` (uuid, FK).
 * Both are matched.
 *
 * Removed by `ON DELETE CASCADE` and not listed: job interviews, notes and
 * events (from `job_applications`), tailoring run jobs (from
 * `batch_tailoring_runs`), and from `users`: `user_resumes`,
 * `extracted_resume_contents`, `enriched_resume_profiles`,
 * `tailoring_questions`, `resume_generation_results`,
 * `resume_replacement_audit`, `password_reset_tokens`.
 */
export const USER_ERASURE_STEPS: readonly ErasureStep[] = [
  {
    table: 'job_applications',
    sql: 'DELETE FROM job_applications WHERE user_id = $1',
  },
  {
    table: 'batch_tailoring_runs',
    sql: 'DELETE FROM batch_tailoring_runs WHERE user_id = $1',
  },
  {
    table: 'resume_generations',
    sql: 'DELETE FROM resume_generations WHERE user_id = $1::text OR "userId" = $1::uuid',
  },
  {
    table: 'ats_match_histories',
    sql: 'DELETE FROM ats_match_histories WHERE user_id = $1',
  },
  {
    table: 'usage_tracking',
    sql: 'DELETE FROM usage_tracking WHERE user_id = $1::text OR "userId" = $1::uuid',
  },
  {
    table: 'user_subscriptions',
    sql: 'DELETE FROM user_subscriptions WHERE user_id = $1',
  },
  {
    // Kept for the revenue trail: amount, currency, status, type, event and
    // dates stay; the person, their email and the raw payload go (§4).
    table: 'payment_history',
    sql: `UPDATE payment_history SET
        user_id = NULL,
        customer_email = NULL,
        payment_gateway_response = '${JSON.stringify(ANONYMISED_GATEWAY_RESPONSE)}'::jsonb,
        metadata = metadata - '{${PAYMENT_METADATA_PERSONAL_KEYS.join(',')}}'::text[],
        anonymized_at = now()
      WHERE user_id = $1`,
  },
  {
    // No FK: nothing else would remove these (§6).
    table: 'queue_messages',
    sql: 'DELETE FROM queue_messages WHERE user_id = $1',
  },
  {
    table: 'beta_invites',
    sql: `UPDATE beta_invites SET
        redeemed_by_user_id = NULL,
        email = CASE
          WHEN lower(email) = (SELECT lower(email) FROM users WHERE id = $1)
          THEN 'erased-' || id || '@${ERASED_INVITE_EMAIL_DOMAIN}'
          ELSE email
        END
      WHERE redeemed_by_user_id = $1
        OR lower(email) = (SELECT lower(email) FROM users WHERE id = $1)`,
  },
  {
    table: 'users',
    sql: 'DELETE FROM users WHERE id = $1',
  },
];
