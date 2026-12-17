/** Stable change ids (J5); the paper and the change list share them. */
export const GENERATION_CHANGE_IDS = {
  SUMMARY: 'summary',
  HEADLINE: 'headline',
  bullet: (role: number, bullet: number): string => `exp${role}-b${bullet}`,
  removedBullet: (role: number, original: number): string =>
    `exp${role}-r${original}`,
  roleTitle: (role: number): string => `exp${role}-title`,
  skills: (category: string): string => `skills-${category}`,
  removedEducation: (index: number): string => `edu-r${index}`,
  removedCertification: (index: number): string => `cert-r${index}`,
} as const;

/** Display sections of changes. */
export const GENERATION_CHANGE_SECTIONS = {
  HEADLINE: 'Headline',
  SUMMARY: 'Summary',
  SKILLS: 'Skills',
  EDUCATION: 'Education',
  CERTIFICATIONS: 'Certifications',
  experience: (company: string): string =>
    company ? `Experience · ${company}` : 'Experience',
} as const;

/** "Q1": a profile question's label from its 0-based order. */
export const questionLabel = (orderIndex: number): string =>
  `Q${orderIndex + 1}`;

/** Key of a profile question's line: "role:bullet". */
export const questionLineKey = (role: number, bullet: number): string =>
  `${role}:${bullet}`;
