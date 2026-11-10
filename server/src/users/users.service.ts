import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { PasswordService } from './password.service';

export interface CreateUserInput {
  email: string;
  username: string;
  password: string;
}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly passwords: PasswordService,
  ) {}

  async create(input: CreateUserInput): Promise<User> {
    const email = normalizeEmail(input.email);

    if (await this.users.exist({ where: { email } })) {
      throw new ConflictException('An account with this email already exists');
    }

    const user = this.users.create({
      email,
      username: input.username.trim(),
      passwordHash: await this.passwords.hash(input.password),
    });

    const saved = await this.users.save(user);
    return this.withoutHash(saved);
  }

  findById(id: string): Promise<User | null> {
    return this.users.findOne({ where: { id } });
  }

  async getById(id: string): Promise<User> {
    const user = await this.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  findByEmail(email: string): Promise<User | null> {
    return this.users.findOne({ where: { email: normalizeEmail(email) } });
  }

  /** Includes the password hash. Only for credential-verification paths. */
  findByEmailWithPassword(email: string): Promise<User | null> {
    return this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email: normalizeEmail(email) })
      .getOne();
  }

  /** Includes the password hash. Only for credential-verification paths. */
  findByIdWithPassword(id: string): Promise<User | null> {
    return this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id })
      .getOne();
  }

  async updateProfile(
    id: string,
    changes: { username?: string; currency?: string },
  ): Promise<User> {
    const user = await this.getById(id);
    if (changes.username !== undefined) user.username = changes.username.trim();
    if (changes.currency !== undefined) user.currency = changes.currency;
    return this.users.save(user);
  }

  async setPassword(id: string, newPassword: string): Promise<void> {
    await this.users.update({ id }, { passwordHash: await this.passwords.hash(newPassword) });
  }

  async markEmailVerified(id: string): Promise<void> {
    await this.users.update({ id, emailVerifiedAt: undefined }, { emailVerifiedAt: new Date() });
  }

  /** Categories, transactions, budgets and tokens cascade at the database level (FK ON DELETE CASCADE). */
  async remove(id: string): Promise<void> {
    await this.users.delete({ id });
  }

  private withoutHash(user: User): User {
    const copy = Object.assign(new User(), user);
    delete (copy as Partial<User>).passwordHash;
    return copy;
  }
}
