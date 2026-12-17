import { JOB_RELEVANCE_CONSTANTS } from '../constants/job-relevance.constants';
import { RELEVANCE_TOOL, buildJobBlock } from './job-relevance.prompt';

describe('buildJobBlock', () => {
  const jd = 'We are hiring a backend engineer to build APIs in Node.js.';

  it('includes position and company when given', () => {
    const block = buildJobBlock('Backend Engineer', 'Acme', jd);
    expect(block).toContain('<position>Backend Engineer</position>');
    expect(block).toContain('<company>Acme</company>');
    expect(block).toContain(jd);
  });

  it('leaves out empty position and company instead of blank tags', () => {
    const block = buildJobBlock('', '   ', jd);
    expect(block).not.toContain('<position>');
    expect(block).not.toContain('<company>');
    expect(block.startsWith('<job_description>')).toBe(true);
    expect(block).toContain(jd);
  });

  it('keeps the one field that is known', () => {
    const block = buildJobBlock('', 'Acme', jd);
    expect(block).not.toContain('<position>');
    expect(block.startsWith('<company>Acme</company>\n<job_description>')).toBe(
      true,
    );
  });
});

describe('RELEVANCE_TOOL schema', () => {
  it('asks for jobPosition and companyName, capped at the stored length', () => {
    const { properties, required } = RELEVANCE_TOOL.input_schema;
    expect(required).toEqual(
      expect.arrayContaining(['jobPosition', 'companyName']),
    );
    expect(properties.jobPosition.maxLength).toBe(
      JOB_RELEVANCE_CONSTANTS.JOB_DETAILS.MAX_LENGTH,
    );
    expect(properties.companyName.maxLength).toBe(
      JOB_RELEVANCE_CONSTANTS.JOB_DETAILS.MAX_LENGTH,
    );
  });
});
