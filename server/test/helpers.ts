import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { MAIL_TRANSPORT, MailTransport, OutgoingMail } from '../src/mail/mail.transport';

export const ORIGIN = 'http://localhost:3200';
export const PASSWORD = 'Valid-password-1';

/** Captures outgoing mail so tests can follow verification/reset links. */
export class CapturingMailTransport implements MailTransport {
  readonly sent: OutgoingMail[] = [];
  async send(mail: OutgoingMail) {
    this.sent.push(mail);
  }
  lastTokenFor(to: string): string {
    const mail = [...this.sent].reverse().find((m) => m.to === to);
    const match = mail?.text.match(/token=([A-Za-z0-9_-]+)/);
    if (!match) throw new Error(`No token mail for ${to}`);
    return decodeURIComponent(match[1]);
  }
}

export interface TestContext {
  app: INestApplication;
  mail: CapturingMailTransport;
  db: DataSource;
}

export async function createTestApp(): Promise<TestContext> {
  const mail = new CapturingMailTransport();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MAIL_TRANSPORT)
    .useValue(mail)
    .compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.init();
  return { app, mail, db: app.get(DataSource) };
}

export async function resetDatabase(db: DataSource) {
  await db.query(
    'TRUNCATE "auth_tokens", "budgets", "transactions", "categories", "users" RESTART IDENTITY CASCADE',
  );
}

let counter = 0;
export const uniqueEmail = (prefix = 'user') => `${prefix}.${Date.now()}.${counter++}@example.com`;

/**
 * A logged-in browser-like agent: keeps cookies and sends the Origin header
 * like a real browser would on state-changing requests.
 */
export async function signupAgent(app: INestApplication, email = uniqueEmail(), username?: string) {
  const agent = request.agent(app.getHttpServer());
  const res = await agent
    .post('/api/v1/auth/signup')
    .set('Origin', ORIGIN)
    .send({ email, username: username ?? `user${counter++}`, password: PASSWORD })
    .expect(201);
  return { agent, user: res.body.user as { id: string; email: string; username: string }, email };
}

export const sampleTransaction = (overrides: Record<string, unknown> = {}) => ({
  clientId: randomUUID(),
  type: 'expense',
  title: 'Groceries',
  amountCents: 4_599,
  occurredOn: '2026-11-08',
  ...overrides,
});

type Agent = Awaited<ReturnType<typeof signupAgent>>['agent'];

/** Creates a category through the API and returns its body. */
export async function createCategory(agent: Agent, name: string) {
  const res = await agent
    .post('/api/v1/categories')
    .set('Origin', ORIGIN)
    .send({ name })
    .expect(201);
  return res.body as { id: string; name: string; transactionCount: number };
}

/** Records a transaction through the API (sampleTransaction defaults) and returns its body. */
export async function createTransaction(agent: Agent, overrides: Record<string, unknown> = {}) {
  const res = await agent
    .post('/api/v1/transactions')
    .set('Origin', ORIGIN)
    .send(sampleTransaction(overrides))
    .expect(201);
  return res.body as {
    id: string;
    clientId: string;
    title: string;
    amountCents: number;
    occurredOn: string;
    category: { id: string; name: string } | null;
  };
}
