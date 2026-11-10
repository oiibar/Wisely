import { ForbiddenException } from '@nestjs/common';
import { Request, Response } from 'express';
import { AppConfigService } from '../../config/app-config.service';
import { CsrfOriginMiddleware } from './csrf-origin.middleware';

const config = {
  get: (key: string) =>
    key === 'appUrl' ? 'http://localhost:3200' : ['https://wisely.example.com/'],
} as unknown as AppConfigService;

const run = (req: Partial<Request>) => {
  const next = jest.fn();
  new CsrfOriginMiddleware(config).use(req as Request, {} as Response, next);
  return next;
};

describe('CsrfOriginMiddleware', () => {
  it('lets safe methods through', () => {
    expect(run({ method: 'GET', headers: { cookie: 'wsl_access=x' } })).toHaveBeenCalled();
  });

  it('lets cookieless requests through (not CSRF-relevant)', () => {
    expect(run({ method: 'POST', headers: { origin: 'https://evil.test' } })).toHaveBeenCalled();
  });

  it('accepts an allowed Origin, normalising case and trailing slash', () => {
    expect(
      run({
        method: 'POST',
        headers: { cookie: 'a=b', origin: 'HTTPS://wisely.example.com' },
      }),
    ).toHaveBeenCalled();
  });

  it('falls back to the Referer origin', () => {
    expect(
      run({
        method: 'DELETE',
        headers: { cookie: 'a=b', referer: 'http://localhost:3200/transactions?q=x' },
      }),
    ).toHaveBeenCalled();
  });

  it('treats loopback aliases of an allowed localhost origin as allowed', () => {
    for (const origin of ['http://127.0.0.1:3200', 'http://[::1]:3200']) {
      expect(run({ method: 'POST', headers: { cookie: 'a=b', origin } })).toHaveBeenCalled();
    }
  });

  it('does not widen loopback to another port or scheme', () => {
    for (const origin of ['http://127.0.0.1:3100', 'https://localhost:3200']) {
      expect(() => run({ method: 'POST', headers: { cookie: 'a=b', origin } })).toThrow(
        ForbiddenException,
      );
    }
  });

  it('rejects a foreign origin', () => {
    expect(() =>
      run({ method: 'POST', headers: { cookie: 'a=b', origin: 'https://evil.test' } }),
    ).toThrow(ForbiddenException);
  });

  it('rejects a cookie-bearing write without Origin or Referer', () => {
    expect(() => run({ method: 'PATCH', headers: { cookie: 'a=b' } })).toThrow(ForbiddenException);
  });
});
