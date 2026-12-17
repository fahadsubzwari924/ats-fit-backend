/** Where a plan amount came from. */
export enum PriceSource {
  /** Read from the payment provider (or its cached copy). */
  PROVIDER = 'provider',
  /** Provider unavailable: the DB's last-known value. */
  LAST_KNOWN = 'last_known',
}
