/** `POST /subscriptions/customer-portal`: Creem's billing page for the user. */
export interface CustomerPortalLink {
  /** Short-lived; made on each click and never stored or logged. */
  url: string;
}
