import { ForbiddenException, Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { AppConfigService } from '../../config/app-config.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF defence for cookie-based auth.
 *
 * Cookies are SameSite=Lax, which already stops cross-site POSTs in modern
 * browsers. As defence in depth, every state-changing request must also carry
 * an Origin (or Referer) header that matches an allowed origin. Browsers
 * always send Origin on cross-origin and same-origin POST/PUT/PATCH/DELETE,
 * and it cannot be set by scripts. Non-browser clients (curl, tests) do not
 * send cookies and are therefore not CSRF-relevant; they are let through
 * when no cookie is present.
 */
@Injectable()
export class CsrfOriginMiddleware implements NestMiddleware {
  private readonly allowed: Set<string>;

  constructor(config: AppConfigService) {
    this.allowed = new Set(
      [config.get('appUrl'), ...config.get('corsOrigins')].map(normalize).flatMap(loopbackAliases),
    );
  }

  use(req: Request, _res: Response, next: NextFunction) {
    if (SAFE_METHODS.has(req.method)) return next();

    const hasCookie = typeof req.headers.cookie === 'string' && req.headers.cookie.length > 0;
    if (!hasCookie) return next();

    const source = req.headers.origin ?? refererOrigin(req.headers.referer);
    if (!source || !this.allowed.has(normalize(source))) {
      throw new ForbiddenException('Cross-site request blocked');
    }
    next();
  }
}

function normalize(origin: string): string {
  return origin.trim().replace(/\/+$/, '').toLowerCase();
}

const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/**
 * localhost, 127.0.0.1 and [::1] are the same machine, and people open the
 * app under any of them. An allowed loopback origin therefore allows its
 * aliases on the same scheme and port. Non-loopback origins are unchanged.
 */
function loopbackAliases(origin: string): string[] {
  try {
    const url = new URL(origin);
    if (!LOOPBACK_HOSTS.includes(url.hostname)) return [origin];
    const port = url.port ? `:${url.port}` : '';
    return LOOPBACK_HOSTS.map((host) => `${url.protocol}//${host}${port}`);
  } catch {
    return [origin];
  }
}

function refererOrigin(referer: string | undefined): string | undefined {
  if (!referer) return undefined;
  try {
    return new URL(referer).origin;
  } catch {
    return undefined;
  }
}
