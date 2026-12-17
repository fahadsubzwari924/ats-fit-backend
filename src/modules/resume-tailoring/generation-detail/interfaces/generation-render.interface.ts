/** POST /resume-tailoring/generations/:id/render (J9). */
export interface GenerationRenderResult {
  templateId: string;
  /** Null when the page count could not be read from the PDF. */
  pageCount: number | null;
}

/** A rendered PDF before it is stored. */
export interface RenderedGenerationPdf {
  buffer: Buffer;
  pageCount: number | null;
}

/** A PDF of the user's version (J6), stored. */
export interface StoredEffectivePdf {
  key: string;
  pageCount: number | null;
}

/** One hourly render budget of the throttle. */
export interface RenderBudget {
  keyPrefix: string;
  maxPerHour: number;
  message: string;
}

/**
 * The PDF a set of decisions needs (`isNew` when this request stored it) and
 * the match score of the user's version (null without one).
 */
export interface DecisionPdf {
  stored: StoredEffectivePdf | null;
  isNew: boolean;
  matchScoreAfter: number | null;
}
