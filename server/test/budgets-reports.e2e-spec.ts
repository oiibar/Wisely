import { randomUUID } from 'crypto';
import request from 'supertest';
import { currentMonth } from '../src/common/money/money';
import { addMonths } from '../src/reports/reports.service';
import {
  ORIGIN,
  TestContext,
  createCategory,
  createTestApp,
  createTransaction,
  resetDatabase,
  signupAgent,
} from './helpers';

describe('Budgets and reports (e2e)', () => {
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
    await request(http).get('/api/v1/budgets?month=2026-11').expect(401);
    await request(http)
      .put('/api/v1/budgets')
      .send({ categoryId: randomUUID(), month: '2026-11', limitCents: 1 })
      .expect(401);
    await request(http).delete(`/api/v1/budgets/${randomUUID()}`).expect(401);
    await request(http).get('/api/v1/reports/summary?from=2026-11-01&to=2026-11-30').expect(401);
    await request(http).get('/api/v1/reports/monthly').expect(401);
  });

  describe('budgets', () => {
    it('upserts idempotently: repeating PUT keeps one budget and replaces the limit', async () => {
      const { agent } = await signupAgent(ctx.app);
      const food = await createCategory(agent, 'Food');
      const put = (limitCents: number) =>
        agent
          .put('/api/v1/budgets')
          .set('Origin', ORIGIN)
          .send({ categoryId: food.id, month: '2026-11', limitCents })
          .expect(200);

      const first = await put(40_000);
      expect(first.body).toMatchObject({
        month: '2026-11',
        category: { id: food.id, name: 'Food' },
        limitCents: 40_000,
        spentCents: 0,
        remainingCents: 40_000,
      });
      const again = await put(40_000);
      const changed = await put(25_000);
      expect(again.body.id).toBe(first.body.id);
      expect(changed.body).toMatchObject({ id: first.body.id, limitCents: 25_000 });

      const list = await agent.get('/api/v1/budgets?month=2026-11').expect(200);
      expect(list.body).toHaveLength(1);
      const other = await agent.get('/api/v1/budgets?month=2026-12').expect(200);
      expect(other.body).toEqual([]);
    });

    it("counts only that month's expenses in that category", async () => {
      const { agent } = await signupAgent(ctx.app);
      const food = await createCategory(agent, 'Food');
      const rent = await createCategory(agent, 'Rent');
      // Counted: Food expenses inside November (both boundaries).
      await createTransaction(agent, {
        categoryId: food.id,
        amountCents: 1_000,
        occurredOn: '2026-11-01',
      });
      await createTransaction(agent, {
        categoryId: food.id,
        amountCents: 2_500,
        occurredOn: '2026-11-30',
      });
      // Not counted: other months, income, other category, uncategorised.
      await createTransaction(agent, {
        categoryId: food.id,
        amountCents: 9_000,
        occurredOn: '2026-10-31',
      });
      await createTransaction(agent, {
        categoryId: food.id,
        amountCents: 9_000,
        occurredOn: '2026-12-01',
      });
      await createTransaction(agent, {
        categoryId: food.id,
        type: 'income',
        amountCents: 9_000,
        occurredOn: '2026-11-15',
      });
      await createTransaction(agent, {
        categoryId: rent.id,
        amountCents: 9_000,
        occurredOn: '2026-11-15',
      });
      await createTransaction(agent, { amountCents: 9_000, occurredOn: '2026-11-15' });

      await agent
        .put('/api/v1/budgets')
        .set('Origin', ORIGIN)
        .send({ categoryId: food.id, month: '2026-11', limitCents: 3_000 })
        .expect(200);
      await agent
        .put('/api/v1/budgets')
        .set('Origin', ORIGIN)
        .send({ categoryId: rent.id, month: '2026-11', limitCents: 100_000 })
        .expect(200);

      const res = await agent.get('/api/v1/budgets?month=2026-11').expect(200);
      expect(res.body).toEqual([
        expect.objectContaining({
          category: { id: food.id, name: 'Food' },
          limitCents: 3_000,
          spentCents: 3_500,
          remainingCents: -500,
        }),
        expect.objectContaining({
          category: { id: rent.id, name: 'Rent' },
          spentCents: 9_000,
          remainingCents: 91_000,
        }),
      ]);
    });

    it('works across a year boundary (December)', async () => {
      const { agent } = await signupAgent(ctx.app);
      const food = await createCategory(agent, 'Food');
      await createTransaction(agent, {
        categoryId: food.id,
        amountCents: 700,
        occurredOn: '2026-12-31',
      });
      await createTransaction(agent, {
        categoryId: food.id,
        amountCents: 900,
        occurredOn: '2027-01-01',
      });
      const res = await agent
        .put('/api/v1/budgets')
        .set('Origin', ORIGIN)
        .send({ categoryId: food.id, month: '2026-12', limitCents: 1_000 })
        .expect(200);
      expect(res.body).toMatchObject({ month: '2026-12', spentCents: 700, remainingCents: 300 });
    });

    it('deletes a budget', async () => {
      const { agent } = await signupAgent(ctx.app);
      const food = await createCategory(agent, 'Food');
      const b = await agent
        .put('/api/v1/budgets')
        .set('Origin', ORIGIN)
        .send({ categoryId: food.id, month: '2026-11', limitCents: 1_000 })
        .expect(200);
      await agent.delete(`/api/v1/budgets/${b.body.id}`).set('Origin', ORIGIN).expect(204);
      await agent.delete(`/api/v1/budgets/${b.body.id}`).set('Origin', ORIGIN).expect(404);
      const list = await agent.get('/api/v1/budgets?month=2026-11').expect(200);
      expect(list.body).toEqual([]);
    });

    it.each(['', '?month=2026-13', '?month=2026-1', '?month=2026-11-01', '?month=nov'])(
      'rejects a bad month query (%s) with 400',
      async (qs) => {
        const { agent } = await signupAgent(ctx.app);
        const res = await agent.get(`/api/v1/budgets${qs}`).expect(400);
        expect(JSON.stringify(res.body.message)).toContain('YYYY-MM');
      },
    );

    it.each([
      [{ month: '2026-00' }, 'YYYY-MM'],
      [{ month: '11-2026' }, 'YYYY-MM'],
      [{ categoryId: 'abc' }, 'Category must be a valid id'],
      [{ limitCents: 0 }, 'greater than zero'],
      [{ limitCents: 1.5 }, 'whole number'],
      [{ limitCents: 1_000_000_001 }, 'too large'],
    ])('validates the PUT body %#', async (override, message) => {
      const { agent } = await signupAgent(ctx.app);
      const res = await agent
        .put('/api/v1/budgets')
        .set('Origin', ORIGIN)
        .send({ categoryId: randomUUID(), month: '2026-11', limitCents: 1_000, ...override })
        .expect(400);
      expect(JSON.stringify(res.body.message)).toContain(message);
    });

    it('returns 404 for an unknown category', async () => {
      const { agent } = await signupAgent(ctx.app);
      await agent
        .put('/api/v1/budgets')
        .set('Origin', ORIGIN)
        .send({ categoryId: randomUUID(), month: '2026-11', limitCents: 1_000 })
        .expect(404);
    });

    it("returns 404 for another user's budget or category (no IDOR)", async () => {
      const { agent: a } = await signupAgent(ctx.app);
      const { agent: b } = await signupAgent(ctx.app);
      const catA = await createCategory(a, 'Food');
      const budgetA = await a
        .put('/api/v1/budgets')
        .set('Origin', ORIGIN)
        .send({ categoryId: catA.id, month: '2026-11', limitCents: 1_000 })
        .expect(200);

      await b.delete(`/api/v1/budgets/${budgetA.body.id}`).set('Origin', ORIGIN).expect(404);
      await b
        .put('/api/v1/budgets')
        .set('Origin', ORIGIN)
        .send({ categoryId: catA.id, month: '2026-11', limitCents: 999_999 })
        .expect(404);
      const listB = await b.get('/api/v1/budgets?month=2026-11').expect(200);
      expect(listB.body).toEqual([]);

      const listA = await a.get('/api/v1/budgets?month=2026-11').expect(200);
      expect(listA.body).toEqual([
        expect.objectContaining({ id: budgetA.body.id, limitCents: 1_000 }),
      ]);
    });
  });

  describe('reports', () => {
    it('summarises totals and per-category breakdown, including uncategorised', async () => {
      const { agent } = await signupAgent(ctx.app);
      const { agent: other } = await signupAgent(ctx.app);
      const food = await createCategory(agent, 'Food');
      const rent = await createCategory(agent, 'Rent');
      await createTransaction(agent, {
        categoryId: food.id,
        amountCents: 1_000,
        occurredOn: '2026-11-01',
      });
      await createTransaction(agent, {
        categoryId: food.id,
        amountCents: 500,
        occurredOn: '2026-11-30',
      });
      await createTransaction(agent, {
        categoryId: rent.id,
        amountCents: 80_000,
        occurredOn: '2026-11-03',
      });
      await createTransaction(agent, {
        type: 'income',
        amountCents: 300_000,
        occurredOn: '2026-11-05',
      });
      await createTransaction(agent, { amountCents: 200, occurredOn: '2026-11-06' });
      // Outside the range and another user's data are excluded.
      await createTransaction(agent, {
        categoryId: food.id,
        amountCents: 7_777,
        occurredOn: '2026-12-01',
      });
      await createTransaction(other, { amountCents: 5_555, occurredOn: '2026-11-10' });

      const res = await agent
        .get('/api/v1/reports/summary?from=2026-11-01&to=2026-11-30')
        .expect(200);
      expect(res.body).toMatchObject({
        from: '2026-11-01',
        to: '2026-11-30',
        incomeCents: 300_000,
        expenseCents: 81_700,
        balanceCents: 218_300,
        transactionCount: 5,
      });
      expect(res.body.byCategory).toEqual([
        { categoryId: rent.id, name: 'Rent', incomeCents: 0, expenseCents: 80_000 },
        { categoryId: food.id, name: 'Food', incomeCents: 0, expenseCents: 1_500 },
        { categoryId: null, name: null, incomeCents: 300_000, expenseCents: 200 },
      ]);
    });

    it('returns zeros for an empty range', async () => {
      const { agent } = await signupAgent(ctx.app);
      const res = await agent
        .get('/api/v1/reports/summary?from=2026-01-01&to=2026-01-31')
        .expect(200);
      expect(res.body).toMatchObject({
        incomeCents: 0,
        expenseCents: 0,
        balanceCents: 0,
        transactionCount: 0,
        byCategory: [],
      });
    });

    it.each([
      '',
      '?from=2026-11-01',
      '?from=2026-11-31&to=2026-12-01',
      '?from=2026-11-10&to=2026-11-01',
      '?from=2000-01-01&to=2026-01-01',
    ])('rejects a bad summary query (%s) with 400', async (qs) => {
      const { agent } = await signupAgent(ctx.app);
      await agent.get(`/api/v1/reports/summary${qs}`).expect(400);
    });

    it('returns a zero-filled monthly series of the requested length, oldest first', async () => {
      const { agent } = await signupAgent(ctx.app);
      const now = currentMonth();
      const twoAgo = addMonths(now, -2);
      await createTransaction(agent, {
        type: 'income',
        amountCents: 10_000,
        occurredOn: `${now}-01`,
      });
      await createTransaction(agent, { amountCents: 2_000, occurredOn: `${now}-01` });
      await createTransaction(agent, { amountCents: 3_000, occurredOn: `${twoAgo}-15` });
      // Just outside a 3-month window.
      await createTransaction(agent, {
        amountCents: 9_999,
        occurredOn: `${addMonths(now, -3)}-28`,
      });

      const res = await agent.get('/api/v1/reports/monthly?months=3').expect(200);
      expect(res.body).toEqual([
        { month: twoAgo, incomeCents: 0, expenseCents: 3_000 },
        { month: addMonths(now, -1), incomeCents: 0, expenseCents: 0 },
        { month: now, incomeCents: 10_000, expenseCents: 2_000 },
      ]);

      const def = await agent.get('/api/v1/reports/monthly').expect(200);
      expect(def.body).toHaveLength(6);
      expect(def.body[5].month).toBe(now);
      const max = await agent.get('/api/v1/reports/monthly?months=24').expect(200);
      expect(max.body).toHaveLength(24);
    });

    it.each(['0', '25', 'abc', '1.5'])('rejects months=%s with 400', async (months) => {
      const { agent } = await signupAgent(ctx.app);
      await agent.get(`/api/v1/reports/monthly?months=${months}`).expect(400);
    });
  });
});
