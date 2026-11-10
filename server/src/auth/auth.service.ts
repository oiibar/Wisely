import { Injectable, Logger, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { AppConfigService } from '../config/app-config.service';
import { MailService } from '../mail/mail.service';
import { User } from '../users/entities/user.entity';
import { PasswordService } from '../users/password.service';
import { UsersService } from '../users/users.service';
import { SignupDto, LoginDto } from './dto/auth.dto';
import { AuthTokenType } from './entities/auth-token.entity';
import { AccessTokenPayload } from './interfaces/authenticated-user.interface';
import { TokenContext, TokensService, durationMs } from './tokens.service';

export interface SessionTokens {
  accessToken: string;
  accessTtlMs: number;
  refreshToken: string;
  refreshTtlMs: number;
}

export interface AuthResult {
  user: User;
  tokens: SessionTokens;
}

const INVALID_CREDENTIALS = 'Email or password is incorrect';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokensService,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
    private readonly config: AppConfigService,
    private readonly dataSource: DataSource,
  ) {}

  private get authConfig() {
    return this.config.get('auth');
  }

  async signup(dto: SignupDto, ctx: TokenContext): Promise<AuthResult> {
    const user = await this.users.create(dto);
    await this.sendVerificationEmail(user);
    this.logger.log(`User signed up: ${user.id}`);
    return { user, tokens: await this.startSession(user, ctx) };
  }

  async login(dto: LoginDto, ctx: TokenContext): Promise<AuthResult> {
    const user = await this.users.findByEmailWithPassword(dto.email);
    if (!user) {
      await this.passwords.verifyDummy(dto.password);
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }
    if (!(await this.passwords.verify(user.passwordHash, dto.password))) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }
    const safeUser = await this.users.getById(user.id);
    return { user: safeUser, tokens: await this.startSession(safeUser, ctx) };
  }

  /**
   * Refresh-token rotation with reuse detection: every refresh consumes the
   * presented token and issues a new one. Presenting an already-consumed
   * token means it was stolen, so every session for that user is revoked.
   */
  async refresh(refreshToken: string | undefined, ctx: TokenContext): Promise<AuthResult> {
    if (!refreshToken) throw new UnauthorizedException('Session expired');

    const record = await this.tokens.findActive(refreshToken, AuthTokenType.Refresh);
    if (!record) {
      const stale = await this.tokens.findAny(refreshToken, AuthTokenType.Refresh);
      if (stale?.usedAt) {
        this.logger.warn(
          `Refresh token reuse detected for user ${stale.userId}; revoking sessions`,
        );
        await this.tokens.revokeAllForUser(stale.userId, AuthTokenType.Refresh);
      }
      throw new UnauthorizedException('Session expired');
    }

    if (!(await this.tokens.consume(record.id))) {
      throw new UnauthorizedException('Session expired');
    }

    const user = await this.users.findById(record.userId);
    if (!user) throw new UnauthorizedException('Session expired');

    return { user, tokens: await this.startSession(user, ctx) };
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    const record = await this.tokens.findActive(refreshToken, AuthTokenType.Refresh);
    if (record) await this.tokens.revoke(record.id);
  }

  async logoutEverywhere(userId: string): Promise<void> {
    await this.tokens.revokeAllForUser(userId, AuthTokenType.Refresh);
  }

  async verifyEmail(token: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const record = await this.tokens.findActive(token, AuthTokenType.EmailVerification, manager);
      if (!record || !(await this.tokens.consume(record.id, manager))) {
        throw new BadRequestException('This verification link is invalid or has expired');
      }
      await manager
        .getRepository(User)
        .update({ id: record.userId }, { emailVerifiedAt: new Date() });
    });
  }

  async resendVerification(userId: string): Promise<void> {
    const user = await this.users.getById(userId);
    if (user.emailVerifiedAt) return;
    await this.sendVerificationEmail(user);
  }

  /**
   * Always resolves the same way regardless of whether the account exists,
   * so the endpoint cannot be used to enumerate registered e-mails.
   */
  async requestPasswordReset(email: string): Promise<void> {
    const user = await this.users.findByEmail(email);
    if (!user) return;

    await this.tokens.revokeAllForUser(user.id, AuthTokenType.PasswordReset);
    const { token } = await this.tokens.issue(
      user.id,
      AuthTokenType.PasswordReset,
      this.authConfig.passwordResetTtl,
    );
    await this.mail.sendPasswordReset(user.email, user.username, token);
  }

  /** Sets the new password and revokes every session in one transaction. */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    const hash = await this.passwords.hash(newPassword);
    await this.dataSource.transaction(async (manager) => {
      const record = await this.tokens.findActive(token, AuthTokenType.PasswordReset, manager);
      if (!record || !(await this.tokens.consume(record.id, manager))) {
        throw new BadRequestException('This reset link is invalid or has expired');
      }
      // Possessing the reset link proves control of the inbox.
      await manager
        .getRepository(User)
        .createQueryBuilder()
        .update()
        .set({ passwordHash: hash, emailVerifiedAt: () => 'COALESCE(email_verified_at, now())' })
        .where('id = :id', { id: record.userId })
        .execute();
      await this.tokens.revokeAllForUser(record.userId, AuthTokenType.Refresh, manager);
    });
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    await this.assertPassword(userId, currentPassword, 'Current password is incorrect');
    await this.users.setPassword(userId, newPassword);
    await this.tokens.revokeAllForUser(userId, AuthTokenType.Refresh);
  }

  async deleteAccount(userId: string, password: string) {
    await this.assertPassword(userId, password, 'Password is incorrect');
    await this.users.remove(userId);
    this.logger.log(`User deleted account: ${userId}`);
  }

  private async assertPassword(userId: string, password: string, message: string) {
    const user = await this.users.findByIdWithPassword(userId);
    if (!user || !(await this.passwords.verify(user.passwordHash, password))) {
      throw new UnauthorizedException(message);
    }
  }

  private async startSession(user: User, ctx: TokenContext): Promise<SessionTokens> {
    const { accessTokenTtl, refreshTokenTtl } = this.authConfig;
    const payload: AccessTokenPayload = { sub: user.id, email: user.email };
    const accessTtlMs = durationMs(accessTokenTtl);
    const accessToken = await this.jwt.signAsync(payload, {
      expiresIn: Math.floor(accessTtlMs / 1000),
    });
    const { token: refreshToken } = await this.tokens.issue(
      user.id,
      AuthTokenType.Refresh,
      refreshTokenTtl,
      ctx,
    );
    return { accessToken, accessTtlMs, refreshToken, refreshTtlMs: durationMs(refreshTokenTtl) };
  }

  private async sendVerificationEmail(user: User) {
    await this.tokens.revokeAllForUser(user.id, AuthTokenType.EmailVerification);
    const { token } = await this.tokens.issue(
      user.id,
      AuthTokenType.EmailVerification,
      this.authConfig.emailVerificationTtl,
    );
    await this.mail.sendEmailVerification(user.email, user.username, token);
  }
}
