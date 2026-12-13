import { HttpStatus } from '@nestjs/common';
import { TooManyRequestsException } from '../../shared/exceptions/custom-http-exceptions';
import {
  CONTACT_THROTTLE_WINDOW_MS,
  MAX_SUBMISSIONS_PER_EMAIL,
  MAX_SUBMISSIONS_PER_IP,
} from './constants/contact-throttle.constants';
import { ContactThrottleService } from './contact-throttle.service';

describe('ContactThrottleService', () => {
  let service: ContactThrottleService;

  beforeEach(() => {
    jest.useFakeTimers();
    service = new ContactThrottleService();
  });
  afterEach(() => jest.useRealTimers());

  const submitFromOneIp = (times: number): void => {
    for (let i = 0; i < times; i++) {
      service.recordSubmission('1.1.1.1', `visitor${i}@example.com`);
    }
  };

  it('answers 429 after the limit for one IP, whatever the email', () => {
    submitFromOneIp(MAX_SUBMISSIONS_PER_IP);

    expect.assertions(2);
    try {
      service.recordSubmission('1.1.1.1', 'another@example.com');
    } catch (error) {
      expect(error).toBeInstanceOf(TooManyRequestsException);
      expect((error as TooManyRequestsException).getStatus()).toBe(
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  });

  it('limits one email address across IPs, ignoring letter case', () => {
    for (let i = 0; i < MAX_SUBMISSIONS_PER_EMAIL; i++) {
      service.recordSubmission(`2.2.2.${i}`, 'jane@example.com');
    }

    expect(() =>
      service.recordSubmission('3.3.3.3', 'Jane@Example.com'),
    ).toThrow(TooManyRequestsException);
  });

  it('leaves other visitors alone', () => {
    submitFromOneIp(MAX_SUBMISSIONS_PER_IP);

    expect(() =>
      service.recordSubmission('4.4.4.4', 'jane@example.com'),
    ).not.toThrow();
  });

  it('allows messages again when the hour is over', () => {
    submitFromOneIp(MAX_SUBMISSIONS_PER_IP);
    jest.advanceTimersByTime(CONTACT_THROTTLE_WINDOW_MS);

    expect(() => submitFromOneIp(1)).not.toThrow();
  });
});
