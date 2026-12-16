import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import { createHash, timingSafeEqual } from 'node:crypto';
import { AuthSettings } from './auth-settings.js';
import type { LoginResponse } from './auth.schemas.js';
import { OWNER } from './owner.js';

const digest = (text: string) => createHash('sha256').update(text).digest();

@Injectable()
export class AuthService {
  constructor(
    private readonly settings: AuthSettings,
    private readonly tokens: TokenService,
  ) {}

  /**
   * A token for the right password. The password is in the environment, not stored hashed, so
   * there is no hash to verify: the digests are compared in constant time instead, and the
   * route is throttled against guessing.
   */
  async login(password: string): Promise<LoginResponse> {
    if (!this.settings.locked) throw new BadRequestException('This backend has no APP_PASSWORD: it is open');
    if (!timingSafeEqual(digest(password), digest(this.settings.password))) {
      throw new UnauthorizedException('Wrong password');
    }
    const { accessToken, expiresIn } = await this.tokens.issue(OWNER.id, { method: 'password' });
    return { accessToken, expiresIn };
  }
}
