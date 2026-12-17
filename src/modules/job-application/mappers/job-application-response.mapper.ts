import type { JobApplication } from '../../../database/entities/job-application.entity';
import type { JobApplicationResponseDto } from '../dtos/job-application-response.dto';
import { withFitBand } from '../../job-relevance/utils/fit-band.util';

/** Maps a job_applications row to the public response shape. */
export function mapJobApplicationToResponse(
  application: JobApplication,
): JobApplicationResponseDto {
  return {
    id: application.id,
    company_name: application.company_name,
    job_position: application.job_position,
    job_description: application.job_description,
    job_url: application.job_url,
    job_location: application.job_location,
    employment_type: application.employment_type,
    work_mode: application.work_mode,
    salary_min: application.salary_min,
    salary_max: application.salary_max,
    salary_currency: application.salary_currency,
    pay_period: application.pay_period,
    salary_negotiable: application.salary_negotiable,
    status: application.status,
    application_source: application.application_source,
    job_board_source: application.job_board_source,
    applied_via: application.applied_via,
    priority: application.priority,
    tags: application.tags,
    application_deadline: application.application_deadline,
    applied_at: application.applied_at,
    decision_deadline: application.decision_deadline,
    next_action: application.next_action,
    cover_letter: application.cover_letter,
    notes: application.notes,
    recruiter_name: application.recruiter_name,
    recruiter_email: application.recruiter_email,
    recruiter_phone: application.recruiter_phone,
    hiring_manager_name: application.hiring_manager_name,
    hiring_manager_email: application.hiring_manager_email,
    contact_phone: application.contact_phone,
    contacts: application.contacts,
    interview_scheduled_at: application.interview_scheduled_at,
    interview_notes: application.interview_notes,
    follow_up_date: application.follow_up_date,
    rejection_stage: application.rejection_stage,
    rejection_reason: application.rejection_reason,
    rejection_feedback_received: application.rejection_feedback_received,
    compensation_offer: application.compensation_offer,
    attachments: application.attachments,
    status_history: application.status_history,
    metadata: application.metadata,
    // Stored fits of any age get the current band (J7).
    fit_result: application.fit_result
      ? withFitBand(application.fit_result)
      : null,
    fit_checked_at: application.fit_checked_at ?? null,
    archived_at: application.archived_at ?? null,
    created_at: application.created_at,
    updated_at: application.updated_at,
    user_id: application.user_id,
  };
}
