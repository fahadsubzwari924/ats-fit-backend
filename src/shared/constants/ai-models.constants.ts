/**
 * AI models
 *
 * Every AI model the backend calls, by the environment variable that picks
 * it. To move to a new model, change the variable in Railway; no code change
 * or deploy of new code is needed. The value here is only used when the
 * variable is unset or empty.
 */
export const AI_MODEL_DEFAULTS = {
  /** Claude: resume optimization and cover letters. */
  CLAUDE_MODEL: 'claude-sonnet-5-5',
  /** Claude: rewriting resume lines with the user's answers. */
  CLAUDE_ENRICHMENT_MODEL: 'claude-haiku-4-5-20251001',
  /** Claude: the job fit check. */
  JOB_RELEVANCE_MODEL: 'claude-haiku-4-5-20251001',
  /** OpenAI: reading the uploaded resume. */
  OPENAI_RESUME_EXTRACTION_MODEL: 'gpt-4o',
  /** OpenAI: analysing the job description. */
  OPENAI_JD_ANALYSIS_MODEL: 'gpt-4o-mini',
  /** OpenAI: writing the "Your numbers" questions. */
  OPENAI_PROFILE_QUESTIONS_MODEL: 'gpt-4o-mini',
  /** OpenAI: resume optimization when Claude fails. */
  OPENAI_OPTIMIZER_FALLBACK_MODEL: 'gpt-4o-2024-11-20',
  /** OpenAI: text embeddings. */
  OPENAI_EMBEDDING_MODEL: 'text-embedding-3-small',
} as const;

export type AiModelSetting = keyof typeof AI_MODEL_DEFAULTS;

/**
 * The model for a setting: the environment variable when set, else the
 * default. Read on each call, so it never sees the environment before the
 * config module has loaded it.
 */
export function aiModel(setting: AiModelSetting): string {
  const value = process.env[setting]?.trim();
  return value || AI_MODEL_DEFAULTS[setting];
}
