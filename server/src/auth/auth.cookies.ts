import { CookieOptions, Response } from 'express';

export const ACCESS_COOKIE = 'wsl_access';
export const REFRESH_COOKIE = 'wsl_refresh';
/**
 * The refresh token is only read by /auth/refresh and /auth/logout, so the
 * cookie is scoped to the auth routes and never sent with other requests.
 * HttpOnly + SameSite=Lax.
 */
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

const base = (secure: boolean): CookieOptions => ({
  httpOnly: true,
  secure,
  sameSite: 'lax',
});

export function setAuthCookies(
  res: Response,
  tokens: { accessToken: string; accessTtlMs: number; refreshToken: string; refreshTtlMs: number },
  secure: boolean,
) {
  res.cookie(ACCESS_COOKIE, tokens.accessToken, {
    ...base(secure),
    path: '/',
    maxAge: tokens.accessTtlMs,
  });
  res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
    ...base(secure),
    path: REFRESH_COOKIE_PATH,
    maxAge: tokens.refreshTtlMs,
  });
}

export function clearAuthCookies(res: Response, secure: boolean) {
  res.clearCookie(ACCESS_COOKIE, { ...base(secure), path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...base(secure), path: REFRESH_COOKIE_PATH });
}
