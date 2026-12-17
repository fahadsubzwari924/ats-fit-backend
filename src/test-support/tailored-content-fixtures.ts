import type {
  Experience,
  TailoredContent,
} from '../modules/resume-tailoring/interfaces/resume-extracted-keywords.interface';

/** Test fixture: one experience entry. */
export function experience(overrides: Partial<Experience> = {}): Experience {
  return {
    company: 'Brightline',
    position: 'Backend Engineer',
    duration: '2021 - 2024',
    location: 'Remote',
    responsibilities: [],
    achievements: [],
    startDate: '2021',
    endDate: '2024',
    ...overrides,
  };
}

/** Test fixture: resume content with sensible defaults. */
export function tailoredContent(
  overrides: Partial<TailoredContent> = {},
): TailoredContent {
  return {
    title: 'Backend Engineer',
    contactInfo: {
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      phone: '',
      location: 'London',
    },
    summary: 'Backend engineer.',
    skills: {
      languages: ['TypeScript'],
      frameworks: [],
      tools: [],
      databases: [],
      concepts: [],
    },
    experience: [],
    education: [],
    certifications: [],
    additionalSections: [],
    ...overrides,
  };
}
