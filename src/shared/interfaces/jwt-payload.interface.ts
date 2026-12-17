export interface JwtPayload {
  sub: string; // or `number` depending on your user ID type
  email: string;
  /** Issued-at, in whole seconds since the epoch (set by `jsonwebtoken`). */
  iat?: number;
}
