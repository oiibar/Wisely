import request from 'supertest';

/**
 * Runs with a tiny auth limit to prove credential endpoints are throttled.
 * The env var is set before the app (and its config) is created.
 */
describe('Rate limiting (e2e)', () => {
  const previous = process.env.AUTH_THROTTLE_LIMIT;
  let close: () => Promise<void>;
  let http: Parameters<typeof request>[0];

  beforeAll(async () => {
    process.env.AUTH_THROTTLE_LIMIT = '3';
    jest.resetModules();
    const { createTestApp } = await import('./helpers');
    const ctx = await createTestApp();
    http = ctx.app.getHttpServer();
    close = () => ctx.app.close();
  });

  afterAll(async () => {
    process.env.AUTH_THROTTLE_LIMIT = previous;
    await close();
  });

  it('returns 429 after AUTH_THROTTLE_LIMIT login attempts', async () => {
    const attempt = () =>
      request(http)
        .post('/api/v1/auth/login')
        .send({ email: 'x@example.com', password: 'whatever-1' });

    for (let i = 0; i < 3; i++) expect((await attempt()).status).toBe(401);
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(Object.keys(blocked.headers).some((h) => h.startsWith('retry-after'))).toBe(true);
  });

  it('does not apply the auth limit to ordinary endpoints', async () => {
    // Unauthenticated, so 401 — but never 429.
    for (let i = 0; i < 6; i++) {
      expect((await request(http).get('/api/v1/categories')).status).toBe(401);
    }
  });
});
