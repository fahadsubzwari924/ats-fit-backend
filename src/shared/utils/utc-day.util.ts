/** Midnight UTC of the day `at` falls in. */
export const startOfUtcDay = (at: Date): Date =>
  new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));

/** Midnight UTC of the day after `at`. */
export const startOfNextUtcDay = (at: Date): Date =>
  new Date(
    Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() + 1),
  );
