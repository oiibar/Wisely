/** What the JWT strategy attaches to `request.user`. */
export interface AuthenticatedUser {
  id: string;
  email: string;
}

/** Access-token claims. `sub` is the user id (RFC 7519). */
export interface AccessTokenPayload {
  sub: string;
  email: string;
}
