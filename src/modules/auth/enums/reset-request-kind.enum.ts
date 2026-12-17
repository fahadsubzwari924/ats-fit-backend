/** What a password reset request sends, decided by how the account signs in. */
export enum ResetRequestKind {
  /** Password account: a working reset link. */
  RESET_LINK = 'reset_link',
  /** Google-only account: an email saying to sign in with Google. */
  GOOGLE_SIGN_IN_NOTICE = 'google_sign_in_notice',
}
