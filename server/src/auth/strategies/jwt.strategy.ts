import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AppConfigService } from '../../config/app-config.service';
import { ACCESS_COOKIE } from '../auth.cookies';
import { AccessTokenPayload, AuthenticatedUser } from '../interfaces/authenticated-user.interface';

const fromCookie = (req: Request): string | null => req?.cookies?.[ACCESS_COOKIE] ?? null;

/**
 * Accepts the access token from the HttpOnly cookie (browser) or a Bearer
 * header (API clients, Swagger). Access tokens are short-lived (15m default);
 * revocation is enforced at refresh time.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: AppConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        fromCookie,
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: config.get('auth').jwtSecret,
      algorithms: ['HS256'],
    });
  }

  validate(payload: AccessTokenPayload): AuthenticatedUser {
    if (!payload?.sub) throw new UnauthorizedException();
    return { id: payload.sub, email: payload.email };
  }
}
