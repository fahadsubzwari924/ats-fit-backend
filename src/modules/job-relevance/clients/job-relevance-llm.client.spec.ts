import { ConfigService } from '@nestjs/config';
import { JOB_RELEVANCE_CONSTANTS } from '../constants/job-relevance.constants';
import { JobRelevanceEngine } from '../enums/job-relevance-engine.enum';
import { JobRelevanceVerdict } from '../enums/job-relevance-verdict.enum';
import { JobRelevanceLlmClient } from './job-relevance-llm.client';
import {
  MISSING_FIT_REASON,
  UNSCORED_FIT_REASON,
} from '../constants/fit-reason.constants';

const dimension = { score: 80, label: 'Aligned' };

function toolResponse(extra: Record<string, unknown>): Response {
  const body = {
    stop_reason: 'tool_use',
    content: [
      {
        type: 'tool_use',
        name: JOB_RELEVANCE_CONSTANTS.LLM.TOOL_NAME,
        input: {
          mandatoryTechs: [{ name: 'Node.js', presentInProfile: true }],
          score: 80,
          verdict: JobRelevanceVerdict.HIGH,
          dimensions: {
            techStack: dimension,
            roleType: dimension,
            experienceLevel: dimension,
          },
          strengths: ['Node.js'],
          ...extra,
        },
      },
    ],
  };
  return { ok: true, json: () => Promise.resolve(body) } as Response;
}

describe('JobRelevanceLlmClient job details', () => {
  const params = {
    profileText: 'Node.js engineer',
    jobPosition: '',
    companyName: '',
    jobDescription: 'Senior Node.js Engineer at Acme. Build APIs.',
  };
  let client: JobRelevanceLlmClient;
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    client = new JobRelevanceLlmClient({
      get: () => undefined,
    } as unknown as ConfigService);
    fetchMock = jest.spyOn(global, 'fetch');
  });

  afterEach(() => fetchMock.mockRestore());

  it('returns the position and company the model read', async () => {
    fetchMock.mockResolvedValueOnce(
      toolResponse({
        jobPosition: ' Senior Node.js Engineer ',
        companyName: 'Acme',
      }),
    );

    const result = await client.score(params);

    expect(result.engine).toBe(JobRelevanceEngine.LLM);
    expect(result.jobPosition).toBe('Senior Node.js Engineer');
    expect(result.companyName).toBe('Acme');
    expect(result.score).toBe(80);
  });

  it('still scores when the model leaves the fields out', async () => {
    fetchMock.mockResolvedValueOnce(toolResponse({}));

    const result = await client.score(params);

    expect(result.engine).toBe(JobRelevanceEngine.LLM);
    expect(result.verdict).toBe(JobRelevanceVerdict.HIGH);
    expect(result.jobPosition).toBe('');
    expect(result.companyName).toBe('');
  });
});

describe('JobRelevanceLlmClient dimension reasons (J7)', () => {
  const params = {
    profileText: 'Node.js engineer',
    jobPosition: 'Engineer',
    companyName: 'Acme',
    jobDescription: 'Senior Node.js Engineer at Acme. Build APIs.',
  };
  let fetchMock: jest.SpyInstance;
  const client = new JobRelevanceLlmClient({
    get: () => undefined,
  } as unknown as ConfigService);

  beforeEach(() => {
    fetchMock = jest.spyOn(global, 'fetch');
  });
  afterEach(() => fetchMock.mockRestore());

  it('keeps each reason, trimmed and on one line', async () => {
    const withReason = (reason: string) => ({ ...dimension, reason });
    fetchMock.mockResolvedValueOnce(
      toolResponse({
        dimensions: {
          techStack: withReason('  You have Node.js,\n as the job asks. '),
          roleType: withReason('Your roles are backend, like this one.'),
          experienceLevel: withReason('You have the 5 years it asks for.'),
        },
      }),
    );

    const { dimensions } = await client.score(params);

    expect(dimensions.techStack.reason).toBe(
      'You have Node.js, as the job asks.',
    );
    expect(dimensions.roleType.reason).toBe(
      'Your roles are backend, like this one.',
    );
  });

  it('uses fixed text when the model left a reason out', async () => {
    fetchMock.mockResolvedValueOnce(toolResponse({}));

    const { dimensions } = await client.score(params);

    expect(dimensions.experienceLevel.reason).toBe(MISSING_FIT_REASON);
  });

  it('a failed call gets the "could not be checked" reason', async () => {
    fetchMock.mockRejectedValue(new Error('boom'));

    const result = await client.score(params);

    expect(result.engine).toBe(JobRelevanceEngine.FALLBACK);
    expect(result.dimensions.techStack.reason).toBe(UNSCORED_FIT_REASON);
  });
});
