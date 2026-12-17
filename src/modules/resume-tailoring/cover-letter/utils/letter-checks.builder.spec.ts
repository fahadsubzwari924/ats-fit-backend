import { LetterNumberKind } from '../enums/letter-number-kind.enum';
import type { CoverLetterContent } from '../../interfaces/cover-letter.interface';
import type { LetterCheckEvidence } from '../interfaces/cover-letter-checks.interface';
import { buildLetterChecks } from './letter-checks.builder';
import { readLetterNumbers } from './letter-numbers.util';

const letter = (body: string[]): CoverLetterContent => ({
  greeting: 'Dear Hiring Team at Acme 2026,',
  opening: 'I am applying for the Senior Engineer role.',
  body,
  closing: 'I would welcome a chat.',
  signoff: 'Best,',
  candidateName: 'Sam Lee',
});

const evidence = (
  extra: Partial<LetterCheckEvidence> = {},
): LetterCheckEvidence => ({
  resumeText:
    'Cut p95 latency by 40% for 2.5M users. Led a team of 6 engineers. Saved $1.2M a year. Made deploys 3x faster. 2019-03',
  experienceYears: 5.6,
  resumeMustHaves: [],
  ...extra,
});

describe('readLetterNumbers', () => {
  it('reads figures and durations as written', () => {
    expect(
      readLetterNumbers(
        'I cut latency by 40%, saved $1.2M, grew to 2.5 million users, 3x faster, 1,200 tickets and 6+ years of Go over 18 months.',
      ).map((number) => [number.text, number.kind]),
    ).toEqual([
      ['6+ years', LetterNumberKind.DURATION],
      ['18 months', LetterNumberKind.DURATION],
      ['40%', LetterNumberKind.FIGURE],
      ['$1.2M', LetterNumberKind.FIGURE],
      ['2.5 million', LetterNumberKind.FIGURE],
      ['3x', LetterNumberKind.FIGURE],
      ['1,200', LetterNumberKind.FIGURE],
    ]);
  });

  it('does not read numbers inside words (K8s, Q3, v2.5)', () => {
    expect(readLetterNumbers('K8s in Q3 on v2.5')).toEqual([]);
  });
});

describe('buildLetterChecks', () => {
  it('marks numbers the resume states, in any written form', () => {
    const checks = buildLetterChecks(
      letter([
        'I cut latency by 40% for 2.5 million users and saved $1.2 million.',
        'I led 6 engineers and made deploys 3x faster.',
      ]),
      evidence(),
    );
    expect(checks.numbersFound.every((number) => number.inResume)).toBe(true);
    expect(checks.numbersNotInResume).toEqual([]);
  });

  it('flags numbers the resume does not state', () => {
    const checks = buildLetterChecks(
      letter(['I cut latency by 55% and led 6 engineers, 4x faster.']),
      evidence(),
    );
    expect(checks.numbersNotInResume).toEqual(['55%', '4x']);
    expect(checks.numbersFound).toContainEqual({
      text: '6',
      kind: LetterNumberKind.FIGURE,
      inResume: true,
    });
  });

  it('a percentage needs a percentage; a plain number matches any form', () => {
    const checks = buildLetterChecks(
      letter(['It reached 40 teams, then 6% of revenue.']),
      evidence(),
    );
    expect(checks.numbersNotInResume).toEqual(['6%']);
  });

  it('checks durations against years worked, not the text', () => {
    const checks = buildLetterChecks(
      letter([
        'With 5 years and 6+ years of it, after 18 months, not 8 years.',
      ]),
      evidence(),
    );
    expect(checks.numbersFound).toEqual([
      { text: '5 years', kind: LetterNumberKind.DURATION, inResume: true },
      { text: '6+ years', kind: LetterNumberKind.DURATION, inResume: true },
      { text: '18 months', kind: LetterNumberKind.DURATION, inResume: true },
      { text: '8 years', kind: LetterNumberKind.DURATION, inResume: false },
    ]);
    expect(checks.numbersNotInResume).toEqual(['8 years']);
    expect(checks.experienceYears).toBe(5.6);
  });

  it('without role dates, a duration is backed only by the same text', () => {
    const checks = buildLetterChecks(
      letter(['After 3 years at Acme and 4 years before.']),
      evidence({ experienceYears: null, resumeText: 'Acme (3 years)' }),
    );
    expect(checks.numbersNotInResume).toEqual(['4 years']);
  });

  it('ignores the greeting and sign-off and lists each number once', () => {
    const checks = buildLetterChecks(
      letter(['I did 40% better, then 40% again.']),
      evidence(),
    );
    expect(checks.numbersFound.map((number) => number.text)).toEqual(['40%']);
  });

  it('lists must-haves the resume has that the letter does not name', () => {
    const checks = buildLetterChecks(
      letter(['I ran services on Kubernetes and wrote Go every day.']),
      evidence({
        resumeMustHaves: ['Kubernetes (K8s)', 'Terraform', 'Go', 'terraform'],
      }),
    );
    expect(checks.keywordsNotMentioned).toEqual(['Terraform']);
  });

  it('matches keywords as whole words (Go is not in "good")', () => {
    const checks = buildLetterChecks(
      letter(['A good fit, with C++ and Node.js.']),
      evidence({ resumeMustHaves: ['Go', 'C++', 'Node.js', 'C'] }),
    );
    expect(checks.keywordsNotMentioned).toEqual(['Go', 'C']);
  });
});
