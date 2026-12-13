import { Injectable, Logger } from '@nestjs/common';
import { TooManyRequestsException } from '../../shared/exceptions/custom-http-exceptions';
import {
  CONTACT_THROTTLE_WINDOW_MS,
  MAX_SUBMISSIONS_PER_EMAIL,
  MAX_SUBMISSIONS_PER_IP,
} from './constants/contact-throttle.constants';
import { SubmissionWindow } from './interfaces/submission-window.interface';

/**
 * Counts messages per sender in memory. That is enough while the API runs as
 * one replica; more replicas would need a shared store.
 */
@Injectable()
export class ContactThrottleService {
  private readonly logger = new Logger(ContactThrottleService.name);
  private readonly windows = new Map<string, SubmissionWindow>();

  recordSubmission(clientIp: string, email: string): void {
    this.removeExpiredWindows();

    const ipKey = `ip:${clientIp}`;
    const emailKey = `email:${email.trim().toLowerCase()}`;

    if (
      this.countFor(ipKey) >= MAX_SUBMISSIONS_PER_IP ||
      this.countFor(emailKey) >= MAX_SUBMISSIONS_PER_EMAIL
    ) {
      this.logger.warn('Contact form limit reached');
      throw new TooManyRequestsException(
        'Too many messages. Please try again in an hour.',
      );
    }

    this.increment(ipKey);
    this.increment(emailKey);
  }

  private countFor(key: string): number {
    return this.windows.get(key)?.count ?? 0;
  }

  private increment(key: string): void {
    const submissionWindow = this.windows.get(key);
    if (submissionWindow) {
      submissionWindow.count += 1;
      return;
    }
    this.windows.set(key, { count: 1, startedAt: Date.now() });
  }

  private removeExpiredWindows(): void {
    const expiresBefore = Date.now() - CONTACT_THROTTLE_WINDOW_MS;
    for (const [key, { startedAt }] of this.windows) {
      if (startedAt <= expiresBefore) this.windows.delete(key);
    }
  }
}
