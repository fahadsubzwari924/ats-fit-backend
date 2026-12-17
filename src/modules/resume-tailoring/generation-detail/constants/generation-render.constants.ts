/** Re-rendering a generation in another template (J9). */
export const GENERATION_RENDER = {
  /** Renders allowed per user per hour window (no credit is used). */
  MAX_PER_HOUR: 20,
  WINDOW_SECONDS: 60 * 60,
  THROTTLE_KEY_PREFIX: 'generation-render',
  REDIS_PROVIDER_TOKEN: 'GENERATION_RENDER_REDIS',
  /** Printed when an old generation has no stored position / company. */
  FALLBACK_JOB_POSITION: 'Position',
  FALLBACK_COMPANY_NAME: 'Company',
  /** Stored as the AI model of this non-AI render. */
  RENDER_ONLY_MODEL: 'none (template re-render)',
} as const;
