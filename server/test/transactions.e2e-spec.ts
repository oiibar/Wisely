import { randomUUID } from 'crypto';
import request from 'supertest';
import {
  ORIGIN,
  TestContext,
  createCategory,
  createTestApp,
  createTransaction,
  resetDatabase,
  sampleTransaction,
  signupAgent,
} from './helpers';

type Item = { id: string; title: string; amountCents: number; occurredOn: string };
const titles = (res: request.Response) => (res.body.items as Item[]).map((t) => t.title);

describe('Transactions (e2e)', () => {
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

  it('requires authentication', async () => {
    await request(http).get('/api/v1/transactions').expect(401);
    await request(http).post('/api/v1/transactions').send(sampleTransaction()).expect(401);
    await request(http).get('/api/v1/transactions/export').expect(401);
    await request(http).get(`/api/v1/transactions/${randomUUID()}`).expect(401);
  });

  describe('create', () => {
    it('creates a transaction with 201 and returns the mapped body', async () => {
      const { agent } = await signupAgent(ctx.app);
      const cat = await createCategory(agent, 'Food');
      const body = sampleTransaction({ categoryId: cat.id, note: 'weekly', title: '  Shop  ' });
      const res = await agent
        .post('/api/v1/transactions')
        .set('Origin', ORIGIN)
        .send(body)
        .expect(201);
      expect(res.body).toMatchObject({
        clientId: body.clientId,
        type: 'expense',
        title: 'Shop',
        amountCents: 4_599,
        occurredOn: '2026-11-08',
        note: 'weekly',
        category: { id: cat.id, name: 'Food' },
      });
      expect(res.body).not.toHaveProperty('userId');
    });

    it('is idempotent on clientId: a replay returns 200 and no duplicate', async () => {
      const { agent } = await signupAgent(ctx.app);
      const body = sampleTransaction();
      const first = await agent
        .post('/api/v1/transactions')
        .set('Origin', ORIGIN)
        .send(body)
        .expect(201);
      const replay = await agent
        .post('/api/v1/transactions')
        .set('Origin', ORIGIN)
        .send(body)
        .expect(200);
      expect(replay.body.id).toBe(first.body.id);
      const list = await agent.get('/api/v1/transactions').expect(200);
      expect(list.body.total).toBe(1);
    });

    it('rejects a clientId reused for a different payload with 409', async () => {
      const { agent } = await signupAgent(ctx.app);
      const body = sampleTransaction();
      await agent.post('/api/v1/transactions').set('Origin', ORIGIN).send(body).expect(201);
      for (const change of [{ amountCents: 1 }, { type: 'income' }, { occurredOn: '2026-01-01' }]) {
        await agent
          .post('/api/v1/transactions')
          .set('Origin', ORIGIN)
          .send({ ...body, ...change })
          .expect(409);
      }
      const list = await agent.get('/api/v1/transactions').expect(200);
      expect(list.body.total).toBe(1);
    });

    it('scopes clientId per user', async () => {
      const { agent: a } = await signupAgent(ctx.app);
      const { agent: b } = await signupAgent(ctx.app);
      const body = sampleTransaction();
      await a.post('/api/v1/transactions').set('Origin', ORIGIN).send(body).expect(201);
      await b.post('/api/v1/transactions').set('Origin', ORIGIN).send(body).expect(201);
    });

    it.each([
      [{ clientId: 'nope' }, 'clientId'],
      [{ type: 'transfer' }, 'income or expense'],
      [{ title: '   ' }, 'Title is required'],
      [{ title: 'x'.repeat(101) }, 'must not exceed 100'],
      [{ amountCents: 0 }, 'greater than zero'],
      [{ amountCents: 12.5 }, 'whole number'],
      [{ amountCents: '100' }, 'whole number'],
      [{ amountCents: 1_000_000_001 }, 'too large'],
      [{ occurredOn: '2026-02-30' }, 'valid YYYY-MM-DD'],
      [{ occurredOn: '08/11/2026' }, 'valid YYYY-MM-DD'],
      [{ occurredOn: '1960-01-01' }, 'between 1970-01-01'],
      [{ categoryId: 'abc' }, 'Category must be a valid id'],
      [{ note: 'x'.repeat(501) }, 'must not exceed 500'],
      [{ userId: randomUUID() }, 'should not exist'],
    ])('validates the body %#', async (override, message) => {
      const { agent } = await signupAgent(ctx.app);
      const res = await agent
        .post('/api/v1/transactions')
        .set('Origin', ORIGIN)
        .send(sampleTransaction(override))
        .expect(400);
      expect(JSON.stringify(res.body.message)).toContain(message);
    });

    it('returns 404 for an unknown category', async () => {
      const { agent } = await signupAgent(ctx.app);
      await agent
        .post('/api/v1/transactions')
        .set('Origin', ORIGIN)
        .send(sampleTransaction({ categoryId: randomUUID() }))
        .expect(404);
    });
  });

  describe('get / patch / delete', () => {
    it('reads, edits and deletes a transaction', async () => {
      const { agent } = await signupAgent(ctx.app);
      const cat = await createCategory(agent, 'Food');
      const tx = await createTransaction(agent, { note: 'n' });

      const got = await agent.get(`/api/v1/transactions/${tx.id}`).expect(200);
      expect(got.body).toMatchObject({ id: tx.id, title: 'Groceries', category: null });

      const patched = await agent
        .patch(`/api/v1/transactions/${tx.id}`)
        .set('Origin', ORIGIN)
        .send({ title: 'Market', amountCents: 100, categoryId: cat.id, note: '' })
        .expect(200);
      expect(patched.body).toMatchObject({
        title: 'Market',
        amountCents: 100,
        note: null,
        category: { id: cat.id, name: 'Food' },
        type: 'expense',
        occurredOn: '2026-11-08',
      });

      const cleared = await agent
        .patch(`/api/v1/transactions/${tx.id}`)
        .set('Origin', ORIGIN)
        .send({ categoryId: null })
        .expect(200);
      expect(cleared.body.category).toBeNull();

      await agent.delete(`/api/v1/transactions/${tx.id}`).set('Origin', ORIGIN).expect(204);
      await agent.get(`/api/v1/transactions/${tx.id}`).expect(404);
      await agent.delete(`/api/v1/transactions/${tx.id}`).set('Origin', ORIGIN).expect(404);
    });

    it('validates patches and ids', async () => {
      const { agent } = await signupAgent(ctx.app);
      const tx = await createTransaction(agent);
      await agent.get('/api/v1/transactions/not-a-uuid').expect(400);
      for (const body of [
        { amountCents: -5 },
        { occurredOn: 'yesterday' },
        { occurredOn: '2200-01-01' },
        { clientId: randomUUID() },
        { type: 'gift' },
      ]) {
        await agent
          .patch(`/api/v1/transactions/${tx.id}`)
          .set('Origin', ORIGIN)
          .send(body)
          .expect(400);
      }
    });
  });

  describe('list', () => {
    let agent: Awaited<ReturnType<typeof signupAgent>>['agent'];
    let food: { id: string };

    beforeAll(async () => {
      ({ agent } = await signupAgent(ctx.app));
      food = await createCategory(agent, 'Food');
      const rent = await createCategory(agent, 'Rent');
      await createTransaction(agent, {
        title: 'Bakery',
        amountCents: 500,
        occurredOn: '2026-10-01',
        categoryId: food.id,
      });
      await createTransaction(agent, {
        title: 'Rent October',
        amountCents: 90_000,
        occurredOn: '2026-10-03',
        categoryId: rent.id,
      });
      await createTransaction(agent, {
        title: 'Salary',
        type: 'income',
        amountCents: 300_000,
        occurredOn: '2026-10-25',
      });
      await createTransaction(agent, {
        title: '100% juice',
        amountCents: 350,
        occurredOn: '2026-11-02',
        categoryId: food.id,
      });
      await createTransaction(agent, {
        title: 'snake_case mug',
        amountCents: 1_200,
        occurredOn: '2026-11-04',
        note: 'gift for Bob',
      });
      await createTransaction(agent, {
        title: '100 apples',
        amountCents: 2_000,
        occurredOn: '2026-11-06',
        categoryId: food.id,
      });
      await createTransaction(agent, {
        title: 'snakeXcase',
        amountCents: 800,
        occurredOn: '2026-11-07',
      });
    });

    it('defaults to newest first with pagination metadata', async () => {
      const res = await agent.get('/api/v1/transactions').expect(200);
      expect(res.body).toMatchObject({ total: 7, page: 1, limit: 20, totalPages: 1 });
      expect(titles(res)[0]).toBe('snakeXcase');
      expect(titles(res)[6]).toBe('Bakery');
    });

    it('filters by date range (inclusive) and type', async () => {
      const oct = await agent.get('/api/v1/transactions?from=2026-10-01&to=2026-10-25').expect(200);
      expect(titles(oct).sort()).toEqual(['Bakery', 'Rent October', 'Salary']);
      const income = await agent.get('/api/v1/transactions?type=income').expect(200);
      expect(titles(income)).toEqual(['Salary']);
      const fromOnly = await agent.get('/api/v1/transactions?from=2026-11-06').expect(200);
      expect(titles(fromOnly)).toEqual(['snakeXcase', '100 apples']);
    });

    it('filters by category and by "none" (uncategorised)', async () => {
      const inFood = await agent.get(`/api/v1/transactions?categoryId=${food.id}`).expect(200);
      expect(titles(inFood).sort()).toEqual(['100 apples', '100% juice', 'Bakery']);
      const none = await agent.get('/api/v1/transactions?categoryId=none').expect(200);
      expect(titles(none).sort()).toEqual(['Salary', 'snakeXcase', 'snake_case mug']);
    });

    it('searches title and note case-insensitively, treating % and _ literally', async () => {
      const pct = await agent.get('/api/v1/transactions').query({ q: '100%' }).expect(200);
      expect(titles(pct)).toEqual(['100% juice']);
      const underscore = await agent.get('/api/v1/transactions').query({ q: 'e_c' }).expect(200);
      expect(titles(underscore)).toEqual(['snake_case mug']);
      const note = await agent.get('/api/v1/transactions').query({ q: 'BOB' }).expect(200);
      expect(titles(note)).toEqual(['snake_case mug']);
      const backslash = await agent.get('/api/v1/transactions').query({ q: '\\' }).expect(200);
      expect(backslash.body.total).toBe(0);
    });

    it('sorts by amount and by date in both directions', async () => {
      const asc = await agent.get('/api/v1/transactions?sort=amount&order=asc').expect(200);
      const amounts = (asc.body.items as Item[]).map((t) => t.amountCents);
      expect(amounts).toEqual([...amounts].sort((x, y) => x - y));
      expect(amounts[0]).toBe(350);
      const desc = await agent.get('/api/v1/transactions?sort=amount&order=desc').expect(200);
      expect((desc.body.items as Item[])[0].amountCents).toBe(300_000);
      const byDate = await agent.get('/api/v1/transactions?sort=occurredOn&order=asc').expect(200);
      const dates = (byDate.body.items as Item[]).map((t) => t.occurredOn);
      expect(dates).toEqual([...dates].sort());
    });

    it('paginates with correct totals and no overlap', async () => {
      const seen: string[] = [];
      for (const page of [1, 2, 3]) {
        const res = await agent.get(`/api/v1/transactions?limit=3&page=${page}`).expect(200);
        expect(res.body).toMatchObject({ total: 7, page, limit: 3, totalPages: 3 });
        expect(res.body.items).toHaveLength(page === 3 ? 1 : 3);
        seen.push(...(res.body.items as Item[]).map((t) => t.id));
      }
      expect(new Set(seen).size).toBe(7);
      const beyond = await agent.get('/api/v1/transactions?limit=3&page=4').expect(200);
      expect(beyond.body.items).toEqual([]);
    });

    it.each([
      'from=2026-11-10&to=2026-11-01',
      'from=2026-13-01',
      'to=nope',
      'type=transfer',
      'categoryId=abc',
      'sort=title',
      'order=up',
      'page=0',
      'limit=101',
      'limit=abc',
      'unknown=1',
    ])('rejects a bad query (%s) with 400', async (qs) => {
      await agent.get(`/api/v1/transactions?${qs}`).expect(400);
    });
  });

  describe('CSV export', () => {
    it('streams a header, signed amounts and neutralises formula injection', async () => {
      const { agent } = await signupAgent(ctx.app);
      const cat = await createCategory(agent, 'Food');
      await createTransaction(agent, {
        title: '=HYPERLINK("http://evil")',
        amountCents: 4_599,
        occurredOn: '2026-11-01',
        categoryId: cat.id,
        note: '@SUM(A1)',
      });
      await createTransaction(agent, {
        title: 'Salary, November',
        type: 'income',
        amountCents: 250_005,
        occurredOn: '2026-11-02',
      });
      await createTransaction(agent, { title: '+cmd', amountCents: 7, occurredOn: '2026-11-03' });

      const res = await agent.get('/api/v1/transactions/export').expect(200);
      expect(res.headers['content-type']).toMatch(/^text\/csv/);
      expect(res.headers['content-disposition']).toMatch(
        /^attachment; filename="wisely-transactions-\d{4}-\d{2}-\d{2}\.csv"$/,
      );
      expect(res.headers['cache-control']).toBe('no-store');

      const lines = res.text.split('\r\n');
      expect(lines[0]).toBe('date,type,title,category,amount,note');
      expect(lines[1]).toBe(
        `2026-11-01,expense,"'=HYPERLINK(""http://evil"")",Food,-45.99,'@SUM(A1)`,
      );
      expect(lines[2]).toBe('2026-11-02,income,"Salary, November",,2500.05,');
      expect(lines[3]).toBe("2026-11-03,expense,'+cmd,,-0.07,");
      expect(lines[4]).toBe('');
      expect(lines).toHaveLength(5);
    });

    it('applies the list filters and only exports own data', async () => {
      const { agent: a } = await signupAgent(ctx.app);
      const { agent: b } = await signupAgent(ctx.app);
      await createTransaction(a, { title: 'Mine', type: 'income', occurredOn: '2026-11-01' });
      await createTransaction(a, { title: 'Old', occurredOn: '2025-01-01' });
      await createTransaction(b, { title: 'Theirs', occurredOn: '2026-11-01' });

      const res = await a.get('/api/v1/transactions/export?from=2026-01-01').expect(200);
      expect(res.text).toContain('Mine');
      expect(res.text).not.toContain('Old');
      expect(res.text).not.toContain('Theirs');
      const income = await a.get('/api/v1/transactions/export?type=expense').expect(200);
      expect(income.text).not.toContain('Mine');
    });

    it('rejects an inverted range with 400', async () => {
      const { agent } = await signupAgent(ctx.app);
      const res = await agent
        .get('/api/v1/transactions/export?from=2026-11-10&to=2026-11-01')
        .expect(400);
      expect(res.headers['content-type']).toMatch(/^application\/json/);
      expect(res.headers['content-disposition']).toBeUndefined();
      expect(res.body.message).toBe('from must not be after to');
    });
  });

  describe('ownership', () => {
    it("returns 404 for another user's transaction and never leaks it", async () => {
      const { agent: a } = await signupAgent(ctx.app);
      const { agent: b } = await signupAgent(ctx.app);
      const tx = await createTransaction(a);

      await b.get(`/api/v1/transactions/${tx.id}`).expect(404);
      await b
        .patch(`/api/v1/transactions/${tx.id}`)
        .set('Origin', ORIGIN)
        .send({ amountCents: 1 })
        .expect(404);
      await b.delete(`/api/v1/transactions/${tx.id}`).set('Origin', ORIGIN).expect(404);
      const listB = await b.get('/api/v1/transactions').expect(200);
      expect(listB.body.total).toBe(0);

      const still = await a.get(`/api/v1/transactions/${tx.id}`).expect(200);
      expect(still.body.amountCents).toBe(4_599);
    });

    it("cannot attach another user's category", async () => {
      const { agent: a } = await signupAgent(ctx.app);
      const { agent: b } = await signupAgent(ctx.app);
      const catA = await createCategory(a, 'A only');
      const txB = await createTransaction(b);

      await b
        .post('/api/v1/transactions')
        .set('Origin', ORIGIN)
        .send(sampleTransaction({ categoryId: catA.id }))
        .expect(404);
      await b
        .patch(`/api/v1/transactions/${txB.id}`)
        .set('Origin', ORIGIN)
        .send({ categoryId: catA.id })
        .expect(404);
      const listByCat = await b.get(`/api/v1/transactions?categoryId=${catA.id}`).expect(200);
      expect(listByCat.body.total).toBe(0);

      const unchanged = await b.get(`/api/v1/transactions/${txB.id}`).expect(200);
      expect(unchanged.body.category).toBeNull();
    });
  });
});
