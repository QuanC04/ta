import { Injectable } from '@nestjs/common';
import { AuthenticationProvider, AuthenticationRegistry, type AuthenticationResult } from '@nestjs/authentication';
import { AuthSettings } from './auth-settings.js';
import { OWNER, type Owner } from './owner.js';

/** Without APP_PASSWORD everyone is the owner, as before the lock existed. Runs first. */
@Injectable()
export class OpenAccessAuth extends AuthenticationProvider<Owner> {
  constructor(
    private readonly settings: AuthSettings,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this, { order: 0 });
  }

  authenticate(): AuthenticationResult<Owner> | null {
    return this.settings.locked ? null : { user: OWNER };
  }
}
