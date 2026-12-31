import { Injectable } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { AuthSettings } from './auth-settings.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/** An <audio> element cannot send the token: its link is signed instead, for about this long. */
export const AUDIO_LINK_DAYS = 7;

/**
 * Links to the API route that plays a track. Locked, they carry an expiry and an HMAC of it:
 * `/tracks/15/audio?exp=…&sig=…`. Open, they are the bare route.
 */
@Injectable()
export class AudioLinks {
  constructor(private readonly settings: AuthSettings) {}

  path(trackId: number, now = Date.now()): string {
    const route = `/tracks/${trackId}/audio`;
    if (!this.settings.locked) return route;
    // Ends at a day boundary: the link stays the same all day, so the browser can cache the MP3.
    const exp = (Math.ceil((now + AUDIO_LINK_DAYS * DAY_MS) / DAY_MS) * DAY_MS) / 1000;
    return `${route}?exp=${exp}&sig=${this.sign(trackId, exp)}`;
  }

  /** True for a link path() made for this track that has not expired (always, when open). */
  verify(trackId: number, exp: string | undefined, sig: string | undefined, now = Date.now()): boolean {
    if (!this.settings.locked) return true;
    const expires = Number(exp);
    if (!Number.isInteger(expires) || expires * 1000 <= now || !sig) return false;
    const expected = Buffer.from(this.sign(trackId, expires));
    const given = Buffer.from(sig);
    return given.length === expected.length && timingSafeEqual(given, expected);
  }

  private sign(trackId: number, exp: number): string {
    return createHmac('sha256', this.settings.secret).update(`audio:${trackId}:${exp}`).digest('base64url');
  }
}
