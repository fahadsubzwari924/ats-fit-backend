import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Interview reminders and "what you sent" (owner, 17 Dec 2026):
 *
 *  - `job_application_interviews.reminder_at`: when Home should remind the
 *    user of the interview. Default the day before at 09:00 UTC; null means
 *    no reminder. Pending future interviews get the default now.
 *  - `resume_generations.pdf_downloaded_at`: first download of the tailored
 *    PDF (Q16: the tracker shows the resume as "ready" from that day).
 */
export class AddInterviewReminderAndPdfDownloadedAt1816800000001 implements MigrationInterface {
  name = 'AddInterviewReminderAndPdfDownloadedAt1816800000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "job_application_interviews" ADD COLUMN IF NOT EXISTS "reminder_at" timestamptz NULL`,
    );
    await queryRunner.query(`
      UPDATE "job_application_interviews"
         SET "reminder_at" = (date_trunc('day', "scheduled_at")
                              - interval '1 day' + interval '9 hours')
                             AT TIME ZONE 'UTC'
       WHERE "reminder_at" IS NULL
         AND "scheduled_at" > LOCALTIMESTAMP
         AND "outcome" = 'pending'
    `);
    await queryRunner.query(
      `ALTER TABLE "resume_generations" ADD COLUMN IF NOT EXISTS "pdf_downloaded_at" timestamptz NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "resume_generations" DROP COLUMN IF EXISTS "pdf_downloaded_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "job_application_interviews" DROP COLUMN IF EXISTS "reminder_at"`,
    );
  }
}
