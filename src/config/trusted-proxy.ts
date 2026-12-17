/**
 * Proxy hops in front of the app (Railway's edge proxy). Express `trust
 * proxy` uses it to take the client IP from X-Forwarded-For.
 */
export const TRUSTED_PROXY_HOPS = 1;
