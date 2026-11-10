import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import ms from 'ms';
import { EntityManager, IsNull, LessThan, MoreThan, Repository } from 'typeorm';
import { AuthToken, AuthTokenType } from './entities/auth-token.entity';

export interface IssuedToken {
  token: string;
  record: AuthToken;
}

export interface TokenContext {
  userAgent?: string | null;
  ip?: string | null;
}

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export const durationMs = (value: string): number => {
  const parsed = (ms as (v: string) => number | undefined)(value);
  if (typeof parsed !== 'number' || Number.isNaN(parsed)) {
    throw new Error(`Invalid duration: ${value}`);
  }
  return parsed;
};

/** Issues, consumes and revokes opaque tokens (refresh, e-mail verification, password reset). */
@Injectable()
export class TokensService {
  constructor(
    @InjectRepository(AuthToken)
    private readonly tokens: Repository<AuthToken>,
  ) {}

  async issue(
    userId: string,
    type: AuthTokenType,
    ttl: string,
    ctx: TokenContext = {},
    manager?: EntityManager,
  ): Promise<IssuedToken> {
    const repo = manager ? manager.getRepository(AuthToken) : this.tokens;
    const token = randomBytes(32).toString('base64url');
    const record = await repo.save(
      repo.create({
        userId,
        type,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + durationMs(ttl)),
        userAgent: ctx.userAgent?.slice(0, 255) ?? null,
        ip: ctx.ip?.slice(0, 45) ?? null,
      }),
    );
    return { token, record };
  }

  /** Returns the live (unused, unrevoked, unexpired) token record, if any. */
  findActive(token: string, type: AuthTokenType, manager?: EntityManager) {
    const repo = manager ? manager.getRepository(AuthToken) : this.tokens;
    return repo.findOne({
      where: {
        tokenHash: hashToken(token),
        type,
        usedAt: IsNull(),
        revokedAt: IsNull(),
        expiresAt: MoreThan(new Date()),
      },
    });
  }

  /** Looks up a token regardless of state. Used for refresh-token reuse detection. */
  findAny(token: string, type: AuthTokenType) {
    return this.tokens.findOne({ where: { tokenHash: hashToken(token), type } });
  }

  /**
   * Atomically marks a token as used. Returns false if it was already used
   * (two concurrent requests with the same token: only one wins).
   */
  async consume(id: string, manager?: EntityManager): Promise<boolean> {
    const repo = manager ? manager.getRepository(AuthToken) : this.tokens;
    const result = await repo.update({ id, usedAt: IsNull() }, { usedAt: new Date() });
    return (result.affected ?? 0) === 1;
  }

  async revoke(id: string): Promise<void> {
    await this.tokens.update({ id, revokedAt: IsNull() }, { revokedAt: new Date() });
  }

  async revokeAllForUser(userId: string, type: AuthTokenType, manager?: EntityManager) {
    const repo = manager ? manager.getRepository(AuthToken) : this.tokens;
    await repo.update({ userId, type, revokedAt: IsNull() }, { revokedAt: new Date() });
  }

  /** Housekeeping: delete tokens that expired more than a day ago. */
  async purgeExpired(): Promise<number> {
    const result = await this.tokens.delete({
      expiresAt: LessThan(new Date(Date.now() - 24 * 60 * 60 * 1000)),
    });
    return result.affected ?? 0;
  }
}
