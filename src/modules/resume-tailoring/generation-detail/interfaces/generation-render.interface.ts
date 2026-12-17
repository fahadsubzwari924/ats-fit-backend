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
