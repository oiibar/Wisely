import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';

/** The hashing algorithm and its parameters live in exactly one place. */
@Injectable()
export class PasswordService {
  // OWASP recommended minimums for Argon2id (2024): m=19 MiB, t=2, p=1.
  private readonly options: argon2.Options = {
    type: argon2.argon2id,
    memoryCost: 19 * 1024,
    timeCost: 2,
    parallelism: 1,
  };

  /** Pre-computed hash used to equalise timing when the account does not exist. */
  private dummyHashPromise: Promise<string> | null = null;

  hash(plain: string): Promise<string> {
    return argon2.hash(plain, this.options);
  }

  async verify(hash: string, plain: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, plain);
    } catch {
      // Malformed hash: a failed comparison, not a 500.
      return false;
    }
  }

  /** Burn the same CPU as a real verification so "user exists" is not observable via latency. */
  async verifyDummy(plain: string): Promise<void> {
    this.dummyHashPromise ??= this.hash('dummy-password-for-timing-equalisation');
    await this.verify(await this.dummyHashPromise, plain);
  }
}
