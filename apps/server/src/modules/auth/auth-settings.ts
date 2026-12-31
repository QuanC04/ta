import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import type { Env } from '../../configs/env.js';

/** Whether the backend is locked, and with what (env validation checks the lengths). */
@Injectable()
export class AuthSettings {
  /** Empty: the API is open (a PC only its owner reaches). */
  readonly password: string;
  /** Signs the tokens and the audio links. Open, nothing is signed: a throwaway key. */
  readonly secret: Buffer;

  constructor(config: ConfigService<Partial<Env>>) {
    // Read loosely: tests load only the settings they need.
    this.password = config.get('APP_PASSWORD', { infer: true }) ?? '';
    const secret = config.get('AUTH_SECRET', { infer: true }) ?? '';
    this.secret = this.password && secret ? Buffer.from(secret) : randomBytes(32);
  }

  get locked(): boolean {
    return this.password !== '';
  }
}
