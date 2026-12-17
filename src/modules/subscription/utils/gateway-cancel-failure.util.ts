import { HttpException } from '@nestjs/common';
import { ERROR_CODES } from '../../../shared/constants/error-codes';

/** True for the 502 thrown when the gateway didn't confirm a user's cancel. */
export function isGatewayCancelFailure(error: unknown): boolean {
  if (!(error instanceof HttpException)) return false;
  const body = error.getResponse();
  return (
    typeof body === 'object' &&
    body !== null &&
    (body as { errorCode?: unknown }).errorCode === ERROR_CODES.CANCEL_FAILED
  );
}
