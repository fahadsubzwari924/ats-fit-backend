import {
  isLegacyClaudeModel,
  resolveTemperature,
  resolveThinking,
  toStructuredOutputSchema,
} from './claude-request-compat.util';

describe('claude-request-compat', () => {
  it.each([
    ['claude-haiku-4-5', true],
    ['claude-haiku-4-5-20251001', true],
    ['claude-sonnet-4-6', true],
    ['claude-sonnet-4-20250514', true],
    ['claude-opus-4-7', false],
    ['claude-sonnet-5', false],
    ['claude-sonnet-5-5', false],
    ['claude-opus-5-5', false],
  ])('%s legacy=%s', (model, legacy) => {
    expect(isLegacyClaudeModel(model)).toBe(legacy);
  });

  it('keeps temperature only on legacy models', () => {
    expect(resolveTemperature('claude-haiku-4-5', 0.1)).toBe(0.1);
    expect(resolveTemperature('claude-sonnet-5-5', 0.1)).toBeUndefined();
  });

  it('turns a thinking budget into adaptive thinking on newer models', () => {
    const budget = { type: 'enabled' as const, budget_tokens: 4000 };
    expect(resolveThinking('claude-sonnet-5-5', budget)).toEqual({
      type: 'adaptive',
    });
    expect(resolveThinking('claude-sonnet-4-6', budget)).toBe(budget);
    expect(resolveThinking('claude-sonnet-5-5', undefined)).toBeUndefined();
  });

  it('makes a tool schema valid for structured outputs without changing it', () => {
    const schema = {
      type: 'object',
      properties: {
        score: { type: 'number', minimum: 0, maximum: 100 },
        tags: {
          type: 'array',
          minItems: 3,
          maxItems: 5,
          items: {
            type: 'object',
            properties: { name: { type: 'string', maxLength: 40 } },
            required: ['name'],
          },
        },
        note: { type: 'array', minItems: 1, items: { type: 'string' } },
      },
      required: ['score'],
    };
    const copy = JSON.parse(JSON.stringify(schema));

    expect(toStructuredOutputSchema(schema)).toEqual({
      type: 'object',
      additionalProperties: false,
      properties: {
        score: { type: 'number' },
        tags: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: { name: { type: 'string' } },
            required: ['name'],
          },
        },
        note: { type: 'array', minItems: 1, items: { type: 'string' } },
      },
      required: ['score'],
    });
    expect(schema).toEqual(copy);
  });
});
