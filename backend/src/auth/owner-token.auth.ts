import { Injectable } from '@nestjs/common';
import { AuthenticationRegistry, type JwtClaims, JwtBearerProvider } from '@nestjs/authentication';
import { OWNER, type Owner } from './owner.js';

/** `Authorization: Bearer <token from POST /auth/login>`. */
@Injectable()
export class OwnerTokenAuth extends JwtBearerProvider<Owner> {
  constructor(registry: AuthenticationRegistry) {
    super(); // verifies with the module's accessToken options
    registry.registerProvider(this, { order: 1 });
  }

  validate({ sub }: JwtClaims): Owner | null {
    return sub === OWNER.id ? OWNER : null;
  }
}
