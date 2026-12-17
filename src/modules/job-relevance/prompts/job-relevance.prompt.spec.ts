import { JOB_RELEVANCE_CONSTANTS } from '../constants/job-relevance.constants';
import {
  RELEVANCE_TOOL,
  RUBRIC_SYSTEM_BLOCK,
  buildJobBlock,
} from './job-relevance.prompt';
import { FIT_REASON_MAX_LENGTH } from '../constants/fit-reason.constants';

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

describe('RELEVANCE_TOOL dimensions (J7)', () => {
  it('requires a capped one-sentence reason on every dimension', () => {
    const { dimensions } = RELEVANCE_TOOL.input_schema.properties;
    for (const name of ['techStack', 'roleType', 'experienceLevel'] as const) {
      const schema = dimensions.properties[name];
      expect(schema.required).toContain('reason');
      expect(schema.properties.reason.maxLength).toBe(FIT_REASON_MAX_LENGTH);
    }
  });

  it('asks for the verdict on the Strong / Good / Not recommended lines', () => {
    expect(RUBRIC_SYSTEM_BLOCK).toContain('score < 65 -> "low"');
    expect(RUBRIC_SYSTEM_BLOCK).toContain('score < 80 -> "medium"');
  });
});
