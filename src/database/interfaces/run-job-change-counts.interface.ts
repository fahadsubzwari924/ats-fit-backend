/**
 * A finished run job's change counts, taken once from the generation's list
 * of changes (`GenerationChangesService`) so the run shows the same numbers
 * as the generation detail (KB 2).
 */
export interface RunJobChangeCounts {
  keywordsAdded: number;
  sectionsChanged: number;
  bulletsChanged: number;
}
