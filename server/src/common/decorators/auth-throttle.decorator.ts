import { SetMetadata } from '@nestjs/common';

export const AUTH_THROTTLE_KEY = 'wisely:auth-throttle';

/**
 * Opts a route into the stricter "auth" rate limit (AUTH_THROTTLE_LIMIT per
 * THROTTLE_TTL_SECONDS per IP), in addition to the default limit.
 * Used on credential and token endpoints to slow down brute forcing.
 */
export const AuthThrottle = () => SetMetadata(AUTH_THROTTLE_KEY, true);
