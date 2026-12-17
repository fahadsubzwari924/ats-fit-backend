import {
  listNumbersInText,
  rewriteKeepsToKnownNumbers,
} from './rewrite-number-check.util';

describe('rewriteKeepsToKnownNumbers', () => {
  it('accepts a rewrite whose numbers come from the answer', () => {
    expect(
      rewriteKeepsToKnownNumbers('Cut load time from 4 min to 20 s', [
        'Improved page load time',
        'from 4 minutes to 20 seconds',
      ]),
    ).toBe(true);
  });

  it('rejects a rewrite with an invented number', () => {
    expect(
      rewriteKeepsToKnownNumbers('Cut load time by 85% for 10,000 users', [
        'Improved page load time',
        'about 85% faster',
      ]),
    ).toBe(false);
  });

  it('treats 1,200 and 1200 as the same number', () => {
    expect(
      rewriteKeepsToKnownNumbers('Served 1,200 clients', ['1200 clients']),
    ).toBe(true);
  });

  it('accepts a rewrite without numbers', () => {
    expect(rewriteKeepsToKnownNumbers('Led the team', ['Led team'])).toBe(true);
  });

  it('lists normalized numbers', () => {
    expect(listNumbersInText('3.50 and 2,000 and 7')).toEqual([
      '3.5',
      '2000',
      '7',
    ]);
  });
});
