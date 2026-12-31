import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { type LoginRequest, loginSchema } from './auth.schemas.js';
import { AuthService } from './auth.service.js';
import { LOGIN_ATTEMPTS, LOGIN_WINDOW_MS } from './auth.constants.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** `{ password }` → `{ accessToken, expiresIn }`; 401 for a wrong password, 429 after too many tries. */
  @Public()
  @Post('login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: LOGIN_ATTEMPTS, ttl: LOGIN_WINDOW_MS } })
  login(@Body({ schema: loginSchema }) body: LoginRequest) {
    return this.auth.login(body.password);
  }
}
