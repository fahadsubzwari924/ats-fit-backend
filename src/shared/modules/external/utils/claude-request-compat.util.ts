/**
 * Claude request compatibility
 *
 * Newer Claude models (Sonnet 5.5, Opus 5.5, Fable 5.x) reject three things
 * older code sends, each with a 400:
 *   - forced tool use (`tool_choice` `tool` / `any`);
 *   - `thinking: {type: 'enabled', budget_tokens}` (Opus 4.7 and later);
 *   - a non-default `temperature` (Opus 4.7 and later, Sonnet 5.x).
 *
 * Callers keep describing what they want (a forced tool, a thinking budget, a
 * temperature); these helpers turn that into a request the model accepts. A
 * forced tool becomes structured output (`output_config.format`) built from the
 * tool's own input schema, so the reply is the same JSON object the tool call
 * used to carry, and works on every current model.
 */

/** Models released before the 4.7 API changes: they keep sampling and budgets. */
const LEGACY_MODEL =
  /^claude-(3[-.]|(opus|sonnet|haiku)-4(-[0-6](\D|$)|-\d{8}|$))/;

export function isLegacyClaudeModel(model: string): boolean {
  return LEGACY_MODEL.test(model);
}

export type ClaudeThinkingRequest =
  | { type: 'enabled'; budget_tokens: number }
  | { type: 'adaptive' };

/** A thinking budget on a newer model becomes adaptive thinking. */
export function resolveThinking(
  model: string,
  thinking: ClaudeThinkingRequest | undefined,
): ClaudeThinkingRequest | undefined {
  if (!thinking) return undefined;
  if (thinking.type === 'enabled' && !isLegacyClaudeModel(model)) {
    return { type: 'adaptive' };
  }
  return thinking;
}

/** Temperature is sent only to models that still accept it. */
export function resolveTemperature(
  model: string,
  temperature: number,
): number | undefined {
  return isLegacyClaudeModel(model) ? temperature : undefined;
}

/** Keywords structured outputs rejects; the caller validates the reply anyway. */
const UNSUPPORTED_KEYWORDS = [
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'minLength',
  'maxLength',
  'maxItems',
  'uniqueItems',
  'pattern',
];

type JsonSchema = Record<string, unknown>;

/**
 * Makes a tool's input schema acceptable to structured outputs: every object
 * gets `additionalProperties: false`, and unsupported constraints are dropped.
 * Returns a copy; the caller's schema is not changed.
 */
export function toStructuredOutputSchema(schema: JsonSchema): JsonSchema {
  return sanitize(schema) as JsonSchema;
}

function sanitize(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(sanitize);
  if (!node || typeof node !== 'object') return node;

  const out: JsonSchema = {};
  for (const [key, value] of Object.entries(node as JsonSchema)) {
    if (UNSUPPORTED_KEYWORDS.includes(key)) continue;
    if (key === 'minItems' && typeof value === 'number' && value > 1) continue;
    out[key] = sanitize(value);
  }

  const isObject = out.type === 'object' || out.properties !== undefined;
  if (isObject) out.additionalProperties = false;
  return out;
}
