import {
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

/** `skip: true` may not come with an answer text: it is one or the other. */
@ValidatorConstraint({ name: 'skipWithoutResponse', async: false })
export class SkipWithoutResponseConstraint implements ValidatorConstraintInterface {
  validate(skip: unknown, args: ValidationArguments): boolean {
    if (skip !== true) return true;
    const { response } = args.object as { response?: unknown };
    return typeof response !== 'string' || response.trim().length === 0;
  }

  defaultMessage(): string {
    return 'skip cannot be true when a response is given';
  }
}
