import 'reflect-metadata';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';
import { Budget } from '../budgets/entities/budget.entity';
import { Category } from '../categories/entities/category.entity';
import { Transaction, TransactionType } from '../transactions/entities/transaction.entity';
import { User } from '../users/entities/user.entity';
import { AppDataSource } from './data-source';

/**
 * Development seed. Idempotent: users are upserted and categories,
 * transactions and budgets are only generated for a user that has none.
 * All data is fictional.
 *
 *   demo@wisely.dev / Demo-password-1   (six months of history and budgets)
 *   alex@wisely.dev / Demo-password-1   (a nearly empty account)
 */
const PASSWORD = 'Demo-password-1';
const MONTHS = 6;

/** Small seeded PRNG (mulberry32) so every seed run produces the same data. */
function prng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Recurring {
  category: string;
  type: TransactionType;
  titles: string[];
  /** Occurrences per month. */
  perMonth: number;
  /** Amount range in cents. */
  min: number;
  max: number;
  /** Fixed day of month, otherwise random. */
  day?: number;
}

const PLAN: Recurring[] = [
  {
    category: 'Salary',
    type: TransactionType.Income,
    titles: ['Monthly salary'],
    perMonth: 1,
    min: 420000,
    max: 420000,
    day: 1,
  },
  {
    category: 'Freelance',
    type: TransactionType.Income,
    titles: ['Website project', 'Logo design', 'Consulting call'],
    perMonth: 1,
    min: 25000,
    max: 90000,
  },
  {
    category: 'Rent',
    type: TransactionType.Expense,
    titles: ['Apartment rent'],
    perMonth: 1,
    min: 140000,
    max: 140000,
    day: 3,
  },
  {
    category: 'Utilities',
    type: TransactionType.Expense,
    titles: ['Electricity', 'Internet', 'Water'],
    perMonth: 3,
    min: 2500,
    max: 9000,
  },
  {
    category: 'Groceries',
    type: TransactionType.Expense,
    titles: ['Supermarket', 'Farmers market', 'Bakery'],
    perMonth: 9,
    min: 1500,
    max: 11000,
  },
  {
    category: 'Transport',
    type: TransactionType.Expense,
    titles: ['Metro card', 'Taxi', 'Fuel'],
    perMonth: 4,
    min: 800,
    max: 6000,
  },
  {
    category: 'Dining out',
    type: TransactionType.Expense,
    titles: ['Lunch with team', 'Pizza night', 'Coffee'],
    perMonth: 6,
    min: 600,
    max: 7500,
  },
  {
    category: 'Entertainment',
    type: TransactionType.Expense,
    titles: ['Cinema', 'Streaming subscription', 'Concert tickets'],
    perMonth: 2,
    min: 1200,
    max: 9000,
  },
  {
    category: 'Health',
    type: TransactionType.Expense,
    titles: ['Pharmacy', 'Gym membership'],
    perMonth: 1,
    min: 2000,
    max: 6000,
  },
];

/** Limits for the current month, in cents. */
const BUDGETS: Record<string, number> = {
  Groceries: 50000,
  'Dining out': 20000,
  Transport: 15000,
  Entertainment: 10000,
};

const pad = (n: number) => String(n).padStart(2, '0');

async function upsertUser(email: string, username: string): Promise<User> {
  const repo = AppDataSource.getRepository(User);
  const existing = await repo.findOne({ where: { email } });
  if (existing) return existing;
  return repo.save(
    repo.create({
      email,
      username,
      currency: 'USD',
      passwordHash: await argon2.hash(PASSWORD, {
        type: argon2.argon2id,
        memoryCost: 19_456,
        timeCost: 2,
        parallelism: 1,
      }),
      emailVerifiedAt: new Date(),
    }),
  );
}

async function seedHistory(user: User, rand: () => number, now: Date): Promise<number> {
  const categoryRepo = AppDataSource.getRepository(Category);
  if (await categoryRepo.exist({ where: { userId: user.id } })) return 0;

  const categories = new Map<string, Category>();
  for (const name of PLAN.map((p) => p.category)) {
    categories.set(name, await categoryRepo.save(categoryRepo.create({ userId: user.id, name })));
  }

  const today = now.toISOString().slice(0, 10);
  const rows: Partial<Transaction>[] = [];
  for (let back = MONTHS - 1; back >= 0; back--) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
    const y = date.getUTCFullYear();
    const m = date.getUTCMonth() + 1;
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    for (const p of PLAN) {
      for (let i = 0; i < p.perMonth; i++) {
        const day = p.day ?? 1 + Math.floor(rand() * daysInMonth);
        const occurredOn = `${y}-${pad(m)}-${pad(day)}`;
        if (occurredOn > today) continue; // no future-dated history
        const cents = p.min + Math.floor(rand() * (p.max - p.min + 1));
        rows.push({
          userId: user.id,
          clientId: randomUUID(),
          categoryId: categories.get(p.category)!.id,
          type: p.type,
          title: p.titles[Math.floor(rand() * p.titles.length)],
          amountCents: Math.round(cents / 5) * 5,
          occurredOn,
          note: null,
        });
      }
    }
  }
  // One uncategorised transaction so the "none" filter has something to show.
  rows.push({
    userId: user.id,
    clientId: randomUUID(),
    categoryId: null,
    type: TransactionType.Expense,
    title: 'Birthday gift',
    amountCents: 3500,
    occurredOn: today,
    note: 'For Sam',
  });
  await AppDataSource.getRepository(Transaction).insert(rows);

  const month = `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}-01`;
  await AppDataSource.getRepository(Budget).insert(
    Object.entries(BUDGETS).map(([name, limitCents]) => ({
      userId: user.id,
      categoryId: categories.get(name)!.id,
      month,
      limitCents,
    })),
  );
  return rows.length;
}

async function main() {
  await AppDataSource.initialize();
  try {
    const demo = await upsertUser('demo@wisely.dev', 'demo');
    const alex = await upsertUser('alex@wisely.dev', 'alex');
    const created = await seedHistory(demo, prng(42), new Date());

    const categoryRepo = AppDataSource.getRepository(Category);
    if (!(await categoryRepo.exist({ where: { userId: alex.id } }))) {
      await categoryRepo.save(categoryRepo.create({ userId: alex.id, name: 'Groceries' }));
    }

    console.log(`Seed complete: 2 demo users, ${created} new transactions.`);
    console.log(`Log in with demo@wisely.dev / ${PASSWORD}`);
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
