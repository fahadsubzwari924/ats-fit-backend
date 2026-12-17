import { ArgumentsHost, HttpStatus } from '@nestjs/common';
import { AllExceptionsFilter } from './exception.filter';
import { ResponseService } from './response.service';
import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  TooManyRequestsException,
} from '../../exceptions/custom-http-exceptions';
import { ResumeReplacementErrorCode } from '../../enums/resume-replacement.enum';
import { ERROR_CODES } from '../../constants/error-codes';

describe('AllExceptionsFilter details', () => {
  const send = (exception: unknown) => {
    const json = jest.fn();
    const status = jest.fn(() => ({ json }));
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ url: '/api/v1/test' }),
      }),
    } as unknown as ArgumentsHost;
    new AllExceptionsFilter(new ResponseService()).catch(exception, host);
    return {
      status: (status.mock.calls[0] as unknown[])[0],
      body: (json.mock.calls[0] as unknown[])[0] as Record<string, unknown>,
    };
  };

  it('passes the details of an allowed code to the client', () => {
    const { status, body } = send(
      new TooManyRequestsException(
        'limit',
        ResumeReplacementErrorCode.ONBOARDING_RESUME_CHANGE_LIMIT_REACHED,
        undefined,
        { used: 3, limit: 3, remaining: 0 },
      ),
    );

    expect(status).toBe(HttpStatus.TOO_MANY_REQUESTS);
    expect(body.details).toEqual({ used: 3, limit: 3, remaining: 0 });
    expect(body.code).toBe('ONBOARDING_RESUME_CHANGE_LIMIT_REACHED');
  });

  it('sends the current version with a cover letter edit conflict (409)', () => {
    const { status, body } = send(
      new ConflictException(
        'stale',
        ERROR_CODES.COVER_LETTER_VERSION_CONFLICT,
        undefined,
        { currentVersion: 4 },
      ),
    );
    expect(status).toBe(HttpStatus.CONFLICT);
    expect(body.details).toEqual({ currentVersion: 4 });
  });

  it('never sends details of other codes (internal config, raw errors)', () => {
    const bad = send(
      new BadRequestException('Invalid AWS config', 'ERR_BAD_REQUEST', [], {
        accessKeyId: 'AKIA-secret',
      }),
    );
    const internal = send(
      new InternalServerErrorException(
        'boom',
        ERROR_CODES.INTERNAL_SERVER,
        null,
        {
          error: 'stack',
        },
      ),
    );

    expect('details' in bad.body).toBe(false);
    expect('details' in internal.body).toBe(false);
    expect(JSON.stringify(bad.body)).not.toContain('AKIA');
  });

  it('keeps the envelope without details when there are none', () => {
    const { body } = send(new TooManyRequestsException('slow down'));
    expect(Object.keys(body).sort()).toEqual(
      ['code', 'data', 'errors', 'message', 'meta', 'status'].sort(),
    );
  });
});
