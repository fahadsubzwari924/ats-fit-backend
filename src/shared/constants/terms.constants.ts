/**
 * Version of the Terms of Service and Privacy Policy a new account accepts
 * ("By continuing you agree…"). Stored on `users.terms_version` together with
 * `users.terms_accepted_at` at signup (email and first Google sign-in).
 *
 * The owner must bump this (the date the terms were published) every time the
 * terms change, so each account records the version it actually accepted.
 */
export const TERMS_VERSION = '2026-12-17';
