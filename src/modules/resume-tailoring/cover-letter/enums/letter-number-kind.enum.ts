/** What a number found in a cover letter is (L3 checks). */
export enum LetterNumberKind {
  /** A figure: "40%", "$1.2M", "3x", "12 engineers". */
  FIGURE = 'figure',
  /** A length of time: "5 years", "6+ years", "18 months". */
  DURATION = 'duration',
}

/** How a figure is expressed; a plain number matches any kind. */
export enum LetterFigureUnit {
  PLAIN = 'plain',
  PERCENT = 'percent',
  MULTIPLIER = 'multiplier',
}
