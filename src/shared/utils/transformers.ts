import { Transform, TransformFnParams } from 'class-transformer';

export function TrimString() {
  return function (target: any, key: string) {
    Transform(({ value }: TransformFnParams) => {
      if (typeof value === 'string') {
        return value.trim();
      }
      return typeof value === 'string' ? value : String(value);
    })(target, key);
  };
}

/** Trims strings; an empty or whitespace-only string becomes `undefined`. */
export function blankToUndefined(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}
