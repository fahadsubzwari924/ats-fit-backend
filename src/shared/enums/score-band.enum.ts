/**
 * The three bands used for every fit score and match score the client sees
 * (owner decision Q11, 17 Dec 2026). Replaces low / medium / high.
 */
export enum ScoreBand {
  STRONG = 'strong',
  GOOD = 'good',
  NOT_RECOMMENDED = 'not_recommended',
}
