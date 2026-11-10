import request from 'supertest';
import {
  ORIGIN,
  PASSWORD,
  TestContext,
  createTestApp,
  resetDatabase,
  signupAgent,
} from './helpers';

describe('Users and health (e2e)', () => {
  let ctx: TestContext;
  let http: ReturnType<TestContext['app']['getHttpServer']>;

  beforeAll(async () => {
    ctx = await createTestApp();
    http = ctx.app.getHttpServer();
    await resetDatabase(ctx.db);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('updates the username', async () => {
    const { agent } = await signupAgent(ctx.app);
    const res = await agent
      .patch('/api/v1/users/me')
      .set('Origin', ORIGIN)
      .send({ username: '  renamed  ' })
      .expect(200);
    expect(res.body.username).toBe('renamed');
    await agent.patch('/api/v1/users/me').set('Origin', ORIGIN).send({ username: 'x' }).expect(400);
  });

  it('changes the password only with the current password, and revokes sessions', async () => {
    const { agent, email } = await signupAgent(ctx.app);
    await agent
      .put('/api/v1/users/me/password')
      .set('Origin', ORIGIN)
      .send({ currentPassword: 'Wrong-pass-1', newPassword: 'Next-password-2' })
      .expect(401);
    await agent
      .put('/api/v1/users/me/password')
      .set('Origin', ORIGIN)
      .send({ currentPassword: PASSWORD, newPassword: 'Next-password-2' })
      .expect(204);

    await agent.post('/api/v1/auth/refresh').set('Origin', ORIGIN).expect(401);
    await request(http)
      .post('/api/v1/auth/login')
      .send({ email, password: 'Next-password-2' })
      .expect(200);
  });

  it('exposes no user listing or admin endpoints', async () => {
    const { agent } = await signupAgent(ctx.app);
    await agent.get('/api/v1/users').expect(404);
  });

  it('reports liveness and readiness', async () => {
    await request(http).get('/api/v1/health/live').expect(200);
    const ready = await request(http).get('/api/v1/health/ready').expect(200);
    expect(ready.body.info.database.status).toBe('up');
  });

  it('returns a consistent error body with a request id', async () => {
    const res = await request(http).get('/api/v1/does-not-exist').expect(404);
    expect(res.body).toEqual(
      expect.objectContaining({
        statusCode: 404,
        error: 'Not Found',
        path: '/api/v1/does-not-exist',
      }),
    );
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('propagates a well-formed upstream request id', async () => {
    const res = await request(http)
      .get('/api/v1/health/live')
      .set('X-Request-Id', 'upstream-id-123');
    expect(res.headers['x-request-id']).toBe('upstream-id-123');
  });

  it('serves Prometheus metrics outside the API prefix', async () => {
    const res = await request(http).get('/metrics').expect(200);
    expect(res.text).toContain('http_requests_total');
  });

  it('sets security headers', async () => {
    const res = await request(http).get('/api/v1/health/live');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain("default-src 'none'");
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('Token cleanup (e2e)', () => {
  it('purges only tokens that expired more than a day ago', async () => {
    const { TokenCleanupService } = await import('../src/auth/token-cleanup.service');
    const ctx = await createTestApp();
    try {
      const { user } = await signupAgent(ctx.app);
      await ctx.db.query(
        `INSERT INTO auth_tokens (user_id, type, token_hash, expires_at)
         VALUES ($1, 'refresh', repeat('a', 64), now() - interval '2 days'),
                ($1, 'refresh', repeat('b', 64), now() - interval '1 hour')`,
        [user.id],
      );
      const removed = await ctx.app.get(TokenCleanupService).run();
      expect(removed).toBe(1);
      const [{ count }] = await ctx.db.query(
        `SELECT count(*)::int AS count FROM auth_tokens WHERE token_hash = repeat('b', 64)`,
      );
      expect(count).toBe(1);
    } finally {
      await ctx.app.close();
    }
  });
});
