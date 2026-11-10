import request from 'supertest';
import {
  ORIGIN,
  PASSWORD,
  TestContext,
  createTestApp,
  resetDatabase,
  signupAgent,
  uniqueEmail,
} from './helpers';

const cookieNames = (res: request.Response) =>
  ((res.headers['set-cookie'] as unknown as string[]) ?? []).map((c) => c.split('=')[0]);

describe('Auth (e2e)', () => {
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

  describe('signup', () => {
    it('creates the account, sets HttpOnly cookies and never returns secrets', async () => {
      const email = uniqueEmail('signup');
      const res = await request(http)
        .post('/api/v1/auth/signup')
        .send({ email: email.toUpperCase(), username: 'ada', password: PASSWORD })
        .expect(201);

      expect(res.body.user).toMatchObject({ email, username: 'ada', emailVerifiedAt: null });
      expect(JSON.stringify(res.body)).not.toMatch(/password|hash|token"/i);
      expect(cookieNames(res)).toEqual(expect.arrayContaining(['wsl_access', 'wsl_refresh']));
      const cookies = (res.headers['set-cookie'] as unknown as string[]).join(';');
      expect(cookies).toMatch(/HttpOnly/);
      expect(cookies).toMatch(/SameSite=Lax/);
      // The refresh token is only ever sent to the auth routes.
      const refresh = (res.headers['set-cookie'] as unknown as string[]).find((c) =>
        c.startsWith('wsl_refresh='),
      );
      expect(refresh).toMatch(/Path=\/api\/v1\/auth(;|$)/);
      expect(ctx.mail.sent.some((m) => m.to === email && /Verify/.test(m.subject))).toBe(true);
    });

    it('rejects duplicate e-mails case-insensitively with 409', async () => {
      const email = uniqueEmail('dup');
      await request(http)
        .post('/api/v1/auth/signup')
        .send({ email, username: 'one', password: PASSWORD })
        .expect(201);
      const res = await request(http)
        .post('/api/v1/auth/signup')
        .send({ email: email.toUpperCase(), username: 'two', password: PASSWORD })
        .expect(409);
      expect(res.body).toMatchObject({ statusCode: 409, error: 'Conflict' });
    });

    it.each([
      [{ email: 'not-an-email', username: 'ada', password: PASSWORD }, 'valid e-mail'],
      [{ email: uniqueEmail(), username: 'a', password: PASSWORD }, 'at least 3'],
      [{ email: uniqueEmail(), username: 'bad name!', password: PASSWORD }, 'may only contain'],
      [{ email: uniqueEmail(), username: 'ada', password: 'short1' }, 'at least 8'],
      [{ email: uniqueEmail(), username: 'ada', password: 'nonumbershere' }, 'number'],
    ])('validates input %#', async (body, message) => {
      const res = await request(http).post('/api/v1/auth/signup').send(body).expect(400);
      expect(JSON.stringify(res.body.message)).toContain(message);
    });

    it('rejects unknown properties (mass assignment)', async () => {
      await request(http)
        .post('/api/v1/auth/signup')
        .send({
          email: uniqueEmail(),
          username: 'ada',
          password: PASSWORD,
          emailVerifiedAt: '2020-01-01',
        })
        .expect(400);
    });
  });

  describe('login', () => {
    it('returns the same 401 for wrong password and unknown user', async () => {
      const { email } = await signupAgent(ctx.app);
      const wrong = await request(http)
        .post('/api/v1/auth/login')
        .send({ email, password: 'Wrong-password-1' })
        .expect(401);
      const unknown = await request(http)
        .post('/api/v1/auth/login')
        .send({ email: uniqueEmail('ghost'), password: PASSWORD })
        .expect(401);
      expect(wrong.body.message).toBe(unknown.body.message);
    });

    it('logs in with correct credentials', async () => {
      const { email } = await signupAgent(ctx.app);
      const res = await request(http)
        .post('/api/v1/auth/login')
        .send({ email, password: PASSWORD })
        .expect(200);
      expect(res.body.user.email).toBe(email);
      expect(cookieNames(res)).toContain('wsl_access');
    });
  });

  describe('session lifecycle', () => {
    it('protects routes, accepts the cookie, and revokes on logout', async () => {
      await request(http).get('/api/v1/users/me').expect(401);

      const { agent } = await signupAgent(ctx.app);
      await agent.get('/api/v1/users/me').expect(200);

      await agent.post('/api/v1/auth/logout').set('Origin', ORIGIN).expect(204);
      await agent.get('/api/v1/users/me').expect(401);
      await agent.post('/api/v1/auth/refresh').set('Origin', ORIGIN).expect(401);
    });

    it('rotates refresh tokens and revokes every session when an old one is replayed', async () => {
      const { agent, email } = await signupAgent(ctx.app);
      const login = await request(http)
        .post('/api/v1/auth/login')
        .send({ email, password: PASSWORD });
      const stolenRefresh = (login.headers['set-cookie'] as unknown as string[])
        .find((c) => c.startsWith('wsl_refresh='))!
        .split(';')[0];

      // Legitimate rotation from the "attacker's" copy first...
      await request(http)
        .post('/api/v1/auth/refresh')
        .set('Cookie', stolenRefresh)
        .set('Origin', ORIGIN)
        .expect(200);
      // ...then a replay of the same token is detected.
      await request(http)
        .post('/api/v1/auth/refresh')
        .set('Cookie', stolenRefresh)
        .set('Origin', ORIGIN)
        .expect(401);

      // All of the user's sessions, including the unrelated agent, are revoked.
      await agent.post('/api/v1/auth/refresh').set('Origin', ORIGIN).expect(401);
    });

    it('accepts a Bearer token for API clients', async () => {
      const { email } = await signupAgent(ctx.app);
      const res = await request(http)
        .post('/api/v1/auth/login')
        .send({ email, password: PASSWORD });
      const access = (res.headers['set-cookie'] as unknown as string[])
        .find((c) => c.startsWith('wsl_access='))!
        .split(';')[0]
        .split('=')[1];
      await request(http)
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      await request(http)
        .get('/api/v1/users/me')
        .set('Authorization', 'Bearer forged.token.value')
        .expect(401);
    });
  });

  describe('CSRF origin check', () => {
    it('blocks cookie-authenticated writes from a foreign origin', async () => {
      const { agent } = await signupAgent(ctx.app);
      await agent
        .post('/api/v1/categories')
        .set('Origin', 'https://evil.example')
        .send({})
        .expect(403);
    });
  });

  describe('email verification', () => {
    it('verifies with a single-use token', async () => {
      const { agent, email } = await signupAgent(ctx.app);
      const token = ctx.mail.lastTokenFor(email);

      await request(http).post('/api/v1/auth/verify-email').send({ token }).expect(204);
      const me = await agent.get('/api/v1/users/me').expect(200);
      expect(me.body.emailVerifiedAt).not.toBeNull();

      await request(http).post('/api/v1/auth/verify-email').send({ token }).expect(400);
    });

    it('rejects unknown tokens', async () => {
      await request(http)
        .post('/api/v1/auth/verify-email')
        .send({ token: 'x'.repeat(43) })
        .expect(400);
    });
  });

  describe('password reset', () => {
    it('does not reveal whether an account exists', async () => {
      const before = ctx.mail.sent.length;
      const res = await request(http)
        .post('/api/v1/auth/password/forgot')
        .send({ email: uniqueEmail('nobody') })
        .expect(202);
      expect(res.body.message).toMatch(/If an account exists/);
      expect(ctx.mail.sent.length).toBe(before);
    });

    it('resets the password once, revokes sessions, and the old password stops working', async () => {
      const { agent, email } = await signupAgent(ctx.app);
      await request(http).post('/api/v1/auth/password/forgot').send({ email }).expect(202);
      const token = ctx.mail.lastTokenFor(email);
      const newPassword = 'Brand-new-pass-2';

      await request(http)
        .post('/api/v1/auth/password/reset')
        .send({ token, password: newPassword })
        .expect(204);
      await request(http)
        .post('/api/v1/auth/password/reset')
        .send({ token, password: newPassword })
        .expect(400);

      await agent.post('/api/v1/auth/refresh').set('Origin', ORIGIN).expect(401);
      await request(http)
        .post('/api/v1/auth/login')
        .send({ email, password: PASSWORD })
        .expect(401);
      await request(http)
        .post('/api/v1/auth/login')
        .send({ email, password: newPassword })
        .expect(200);
    });

    it('only the newest reset link is valid', async () => {
      const { email } = await signupAgent(ctx.app);
      await request(http).post('/api/v1/auth/password/forgot').send({ email });
      const first = ctx.mail.lastTokenFor(email);
      await request(http).post('/api/v1/auth/password/forgot').send({ email });
      await request(http)
        .post('/api/v1/auth/password/reset')
        .send({ token: first, password: 'Another-pass-3' })
        .expect(400);
    });
  });
});
