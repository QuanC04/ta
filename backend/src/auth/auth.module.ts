import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { ThrottlerModule } from '@nestjs/throttler';
import { AudioLinksModule } from './audio-links.module.js';
import { AuthSettings } from './auth-settings.js';
import { AuthController } from './auth.controller.js';
import { TOKEN_TTL, LOGIN_ATTEMPTS, LOGIN_WINDOW_MS } from './auth.constants.js';
import { AuthService } from './auth.service.js';
import { OpenAccessAuth } from './open-access.auth.js';
import { OwnerTokenAuth } from './owner-token.auth.js';

/**
 * The lock: a global guard puts every route behind the token POST /auth/login gives for
 * APP_PASSWORD (`@Public()` opens one). Without APP_PASSWORD everyone gets in.
 */
@Module({
  imports: [
    AudioLinksModule,
    AuthenticationModule.forRootAsync({
      imports: [AudioLinksModule],
      inject: [AuthSettings],
      useFactory: (settings: AuthSettings) => ({
        accessToken: { key: settings.secret, ttl: TOKEN_TTL },
        refreshToken: false,
      }),
    }),
    // Only the login route uses it (@UseGuards there), not a global guard.
    ThrottlerModule.forRoot([{ limit: LOGIN_ATTEMPTS, ttl: LOGIN_WINDOW_MS }]),
  ],
  controllers: [AuthController],
  providers: [AuthService, OpenAccessAuth, OwnerTokenAuth],
})
export class AuthModule {}
