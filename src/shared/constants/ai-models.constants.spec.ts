import { AI_MODEL_DEFAULTS, aiModel } from './ai-models.constants';

describe('aiModel', () => {
  const key = 'OPENAI_JD_ANALYSIS_MODEL';
  const saved = process.env[key];
  afterEach(() => {
    if (saved === undefined) delete process.env[key];
    else process.env[key] = saved;
  });

  it('uses the default when the variable is unset or empty', () => {
    delete process.env[key];
    expect(aiModel(key)).toBe(AI_MODEL_DEFAULTS[key]);
    process.env[key] = '  ';
    expect(aiModel(key)).toBe(AI_MODEL_DEFAULTS[key]);
  });

  it('uses the variable when set, read on each call', () => {
    process.env[key] = 'gpt-new';
    expect(aiModel(key)).toBe('gpt-new');
    process.env[key] = 'gpt-newer';
    expect(aiModel(key)).toBe('gpt-newer');
  });
});
