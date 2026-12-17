import {
  displayNameOrUndefined,
  greetingName,
  NEUTRAL_GREETING_NAME,
} from './greeting-name.util';

describe('greeting-name.util', () => {
  describe('greetingName', () => {
    it('returns the trimmed name when there is one', () => {
      expect(greetingName('  Sara Khan ')).toBe('Sara Khan');
    });

    it.each([null, undefined, '', '   '])(
      'falls back to "there" for %p',
      (name) => {
        expect(greetingName(name)).toBe(NEUTRAL_GREETING_NAME);
        expect(`Hi ${greetingName(name)}`).toBe('Hi there');
      },
    );
  });

  describe('displayNameOrUndefined', () => {
    it('returns the trimmed name', () => {
      expect(displayNameOrUndefined(' Ali ')).toBe('Ali');
    });

    it.each([null, undefined, '', '  '])('returns undefined for %p', (name) => {
      expect(displayNameOrUndefined(name)).toBeUndefined();
    });
  });
});
