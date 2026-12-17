import {
  cleanJobDetail,
  parseJobDetailsFromDescription,
} from './job-details-from-description.parser';

describe('parseJobDetailsFromDescription', () => {
  it('returns both fields when the model sends them', () => {
    expect(
      parseJobDetailsFromDescription({
        jobPosition: 'Senior Backend Engineer',
        companyName: 'Acme Corp',
      }),
    ).toEqual({
      jobPosition: 'Senior Backend Engineer',
      companyName: 'Acme Corp',
    });
  });

  it('treats missing or non-string fields as empty', () => {
    expect(parseJobDetailsFromDescription({})).toEqual({
      jobPosition: '',
      companyName: '',
    });
    expect(
      parseJobDetailsFromDescription({ jobPosition: 42, companyName: null }),
    ).toEqual({ jobPosition: '', companyName: '' });
  });

  it('trims and collapses whitespace', () => {
    expect(cleanJobDetail('  Staff\n  Engineer \t')).toBe('Staff Engineer');
    expect(cleanJobDetail('   ')).toBe('');
  });

  it('caps an overlong value at 100 characters', () => {
    const cleaned = cleanJobDetail(`${'a'.repeat(99)} ${'b'.repeat(50)}`);
    expect(cleaned.length).toBeLessThanOrEqual(100);
    expect(cleaned).toBe('a'.repeat(99));
  });

  it('turns "unknown"-style placeholders into empty strings', () => {
    expect(cleanJobDetail('Unknown')).toBe('');
    expect(cleanJobDetail('N/A')).toBe('');
    expect(cleanJobDetail('Not specified')).toBe('');
    expect(cleanJobDetail('Unknown Worlds Entertainment')).toBe(
      'Unknown Worlds Entertainment',
    );
  });
});
