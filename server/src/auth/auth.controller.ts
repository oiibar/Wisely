import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { AuthThrottle } from '../common/decorators/auth-throttle.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AppConfigService } from '../config/app-config.service';
import { REFRESH_COOKIE, clearAuthCookies, setAuthCookies } from './auth.cookies';
import { AuthResult, AuthService } from './auth.service';
import { ForgotPasswordDto, LoginDto, ResetPasswordDto, SignupDto, TokenDto } from './dto/auth.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { AuthenticatedUser } from './interfaces/authenticated-user.interface';
import { TokenContext } from './tokens.service';

@ApiTags('auth')
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: AppConfigService,
  ) {}

  @Post('signup')
  @AuthThrottle()
  @ApiOperation({ summary: 'Create an account and start a session (sets auth cookies)' })
  @ApiResponse({ status: 201, description: 'Account created' })
  @ApiResponse({ status: 409, description: 'E-mail already registered' })
  async signup(
    @Body() dto: SignupDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.respond(res, await this.auth.signup(dto, context(req)));
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @AuthThrottle()
  @ApiOperation({ summary: 'Log in (sets auth cookies)' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.respond(res, await this.auth.login(dto, context(req)));
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth(REFRESH_COOKIE)
  @ApiOperation({ summary: 'Rotate the refresh token and issue a new access token' })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    try {
      return this.respond(
        res,
        await this.auth.refresh(req.cookies?.[REFRESH_COOKIE], context(req)),
      );
    } catch (error) {
      clearAuthCookies(res, this.secure);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke the current session and clear cookies' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE]);
    clearAuthCookies(res, this.secure);
  }

  @Post('logout-all')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke every session of the current user' })
  async logoutAll(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.logoutEverywhere(user.id);
    clearAuthCookies(res, this.secure);
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.NO_CONTENT)
  @AuthThrottle()
  @ApiOperation({ summary: 'Confirm e-mail address with the token from the verification e-mail' })
  async verifyEmail(@Body() dto: TokenDto) {
    await this.auth.verifyEmail(dto.token);
  }

  @Post('verify-email/resend')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @AuthThrottle()
  @ApiOperation({ summary: 'Send a new verification e-mail' })
  async resendVerification(@CurrentUser() user: AuthenticatedUser) {
    await this.auth.resendVerification(user.id);
  }

  @Post('password/forgot')
  @HttpCode(HttpStatus.ACCEPTED)
  @AuthThrottle()
  @ApiOperation({ summary: 'Request a password-reset e-mail (always 202, no account enumeration)' })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    await this.auth.requestPasswordReset(dto.email);
    return { message: 'If an account exists for this e-mail, a reset link has been sent.' };
  }

  @Post('password/reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  @AuthThrottle()
  @ApiOperation({ summary: 'Set a new password using a reset token (revokes all sessions)' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.auth.resetPassword(dto.token, dto.password);
  }

  private get secure() {
    return this.config.get('auth').cookieSecure;
  }

  private respond(res: Response, result: AuthResult) {
    setAuthCookies(res, result.tokens, this.secure);
    // Tokens travel only in HttpOnly cookies, never in the body.
    return {
      user: result.user,
      accessTokenExpiresIn: Math.floor(result.tokens.accessTtlMs / 1000),
    };
  }
}

function context(req: Request): TokenContext {
  return { userAgent: req.headers['user-agent'] ?? null, ip: req.ip ?? null };
}
