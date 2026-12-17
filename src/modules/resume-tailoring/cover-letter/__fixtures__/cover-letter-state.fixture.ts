import type { CoverLetterResult } from '../../interfaces/cover-letter.interface';
import { CoverLetterStatus } from '../enums/cover-letter-status.enum';
import type { CoverLetterState } from '../interfaces/cover-letter-state.interface';

export const GENERATION_ID = '11111111-1111-4111-8111-111111111111';
export const USER_ID = 'user-1';

export const writtenLetter = (): CoverLetterResult => ({
  coverLetter: {
    greeting: 'Dear team,',
    opening: 'I cut latency by 40%.',
    body: ['I led 6 engineers.', 'I have 5 years of Go.'],
    closing: 'Thanks.',
    signoff: 'Best,',
    candidateName: 'Sam Lee',
  },
  metadata: {
    keyThemesAddressed: ['latency'],
    toneProfile: 'professional-confident',
    wordCount: 99,
  },
});

export const letterState = (
  overrides: Partial<CoverLetterState> = {},
): CoverLetterState => ({
  generationId: GENERATION_ID,
  written: null,
  edited: null,
  status: CoverLetterStatus.NONE,
  startedAt: null,
  generatedAt: null,
  editedAt: null,
  version: 0,
  downloadedAt: null,
  jobPosition: 'Engineer',
  companyName: 'Acme',
  ...overrides,
});

export const readyState = (
  overrides: Partial<CoverLetterState> = {},
): CoverLetterState =>
  letterState({
    written: writtenLetter(),
    status: CoverLetterStatus.READY,
    generatedAt: new Date('2026-12-01T10:00:00Z'),
    version: 1,
    ...overrides,
  });

export const userContext = {
  userId: USER_ID,
  userType: 'registered',
  plan: 'freemium',
  ipAddress: '127.0.0.1',
  userAgent: 'jest',
};
export const writingInput = {
  jobAnalysis: { title: 'Engineer' },
  candidateContent: { contactInfo: { name: 'Sam' } },
  companyName: 'Acme',
  jobPosition: 'Engineer',
};
