import request from 'supertest';
import {
  ORIGIN,
  TestContext,
  createCategory,
  createTestApp,
  createTransaction,
  resetDatabase,
  signupAgent,
} from './helpers';

describe('Categories (e2e)', () => {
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
    await request(http).get('/api/v1/categories').expect(401);
    await request(http).post('/api/v1/categories').send({ name: 'Food' }).expect(401);
  });

  it('creates, lists (sorted, case-insensitive), renames and deletes', async () => {
    const { agent } = await signupAgent(ctx.app);
    const food = await createCategory(agent, '  Food  ');
    expect(food).toMatchObject({ name: 'Food', transactionCount: 0 });
    await createCategory(agent, 'bills');

    const list = await agent.get('/api/v1/categories').expect(200);
    expect(list.body.map((c: { name: string }) => c.name)).toEqual(['bills', 'Food']);

    const renamed = await agent
      .patch(`/api/v1/categories/${food.id}`)
      .set('Origin', ORIGIN)
      .send({ name: 'Groceries' })
      .expect(200);
    expect(renamed.body).toMatchObject({ id: food.id, name: 'Groceries' });

    await agent.delete(`/api/v1/categories/${food.id}`).set('Origin', ORIGIN).expect(204);
    await agent.delete(`/api/v1/categories/${food.id}`).set('Origin', ORIGIN).expect(404);
    const after = await agent.get('/api/v1/categories').expect(200);
    expect(after.body.map((c: { name: string }) => c.name)).toEqual(['bills']);
  });

  it.each([
    [{}, 'Name is required'],
    [{ name: '   ' }, 'Name is required'],
    [{ name: 'x'.repeat(41) }, 'must not exceed 40'],
    [{ name: 42 }, 'string'],
    [{ name: 'Ok', userId: 'someone' }, 'should not exist'],
  ])('validates the body %#', async (body, message) => {
    const { agent } = await signupAgent(ctx.app);
    const res = await agent.post('/api/v1/categories').set('Origin', ORIGIN).send(body).expect(400);
    expect(JSON.stringify(res.body.message)).toContain(message);
  });

  it('rejects a malformed id with 400', async () => {
    const { agent } = await signupAgent(ctx.app);
    await agent
      .patch('/api/v1/categories/not-a-uuid')
      .set('Origin', ORIGIN)
      .send({ name: 'x' })
      .expect(400);
  });

  it('rejects duplicate names case-insensitively with 409 (create and rename)', async () => {
    const { agent } = await signupAgent(ctx.app);
    await createCategory(agent, 'Food');
    const res = await agent
      .post('/api/v1/categories')
      .set('Origin', ORIGIN)
      .send({ name: 'FOOD' })
      .expect(409);
    expect(res.body).toMatchObject({ statusCode: 409, error: 'Conflict' });

    const other = await createCategory(agent, 'Travel');
    await agent
      .patch(`/api/v1/categories/${other.id}`)
      .set('Origin', ORIGIN)
      .send({ name: 'food' })
      .expect(409);

    // A different user may use the same name.
    const { agent: other2 } = await signupAgent(ctx.app);
    await createCategory(other2, 'food');
  });

  it('reports transactionCount per category', async () => {
    const { agent } = await signupAgent(ctx.app);
    const food = await createCategory(agent, 'Food');
    const rent = await createCategory(agent, 'Rent');
    await createTransaction(agent, { categoryId: food.id });
    await createTransaction(agent, { categoryId: food.id });
    await createTransaction(agent, { categoryId: rent.id });
    await createTransaction(agent);

    const list = await agent.get('/api/v1/categories').expect(200);
    const counts = Object.fromEntries(
      list.body.map((c: { name: string; transactionCount: number }) => [
        c.name,
        c.transactionCount,
      ]),
    );
    expect(counts).toEqual({ Food: 2, Rent: 1 });

    const renamed = await agent
      .patch(`/api/v1/categories/${food.id}`)
      .set('Origin', ORIGIN)
      .send({ name: 'Groceries' })
      .expect(200);
    expect(renamed.body.transactionCount).toBe(2);
  });

  it('deleting a category keeps its transactions (uncategorised) and removes its budgets', async () => {
    const { agent } = await signupAgent(ctx.app);
    const food = await createCategory(agent, 'Food');
    const tx = await createTransaction(agent, { categoryId: food.id, occurredOn: '2026-11-05' });
    await agent
      .put('/api/v1/budgets')
      .set('Origin', ORIGIN)
      .send({ categoryId: food.id, month: '2026-11', limitCents: 10_000 })
      .expect(200);

    await agent.delete(`/api/v1/categories/${food.id}`).set('Origin', ORIGIN).expect(204);

    const after = await agent.get(`/api/v1/transactions/${tx.id}`).expect(200);
    expect(after.body.category).toBeNull();
    const budgets = await agent.get('/api/v1/budgets?month=2026-11').expect(200);
    expect(budgets.body).toEqual([]);
    const [{ count }] = await ctx.db.query(
      'SELECT COUNT(*)::int AS count FROM budgets WHERE category_id = $1',
      [food.id],
    );
    expect(count).toBe(0);
  });

  it("returns 404 for another user's category (no IDOR)", async () => {
    const { agent: a } = await signupAgent(ctx.app);
    const { agent: b } = await signupAgent(ctx.app);
    const cat = await createCategory(a, 'Private');

    await b
      .patch(`/api/v1/categories/${cat.id}`)
      .set('Origin', ORIGIN)
      .send({ name: 'Mine now' })
      .expect(404);
    await b.delete(`/api/v1/categories/${cat.id}`).set('Origin', ORIGIN).expect(404);
    const listB = await b.get('/api/v1/categories').expect(200);
    expect(listB.body).toEqual([]);

    const listA = await a.get('/api/v1/categories').expect(200);
    expect(listA.body).toEqual([expect.objectContaining({ id: cat.id, name: 'Private' })]);
  });
});
