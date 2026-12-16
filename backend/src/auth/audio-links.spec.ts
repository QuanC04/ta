import { ConfigService } from '@nestjs/config';
import { AUDIO_LINK_DAYS, AudioLinks } from './audio-links.js';
import { AuthSettings } from './auth-settings.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 16, 9, 30);

const links = (settings: Record<string, string>) => new AudioLinks(new AuthSettings(new ConfigService(settings)));
const locked = links({ APP_PASSWORD: 'a long password', AUTH_SECRET: 's'.repeat(32) });

function query(path: string) {
  const url = new URL(path, 'http://api');
  return { exp: url.searchParams.get('exp') ?? undefined, sig: url.searchParams.get('sig') ?? undefined };
}

describe('AudioLinks', () => {
  it('gives the bare route, and accepts anything, on an open backend', () => {
    const open = links({});

    expect(open.path(15, now)).toBe('/tracks/15/audio');
    expect(open.verify(15, undefined, undefined, now)).toBe(true);
  });

  it('signs the route of a locked backend, valid for that track', () => {
    const path = locked.path(15, now);
    const { exp, sig } = query(path);

    expect(path).toMatch(/^\/tracks\/15\/audio\?exp=\d+&sig=[\w-]+$/);
    expect(locked.verify(15, exp, sig, now)).toBe(true);
    expect(locked.verify(16, exp, sig, now)).toBe(false);
  });

  it('lasts about a week and ends at a day boundary, so the link is the same all day', () => {
    const { exp } = query(locked.path(15, now));
    const expiresMs = Number(exp) * 1000;

    expect(expiresMs % DAY_MS).toBe(0);
    expect(expiresMs - now).toBeGreaterThanOrEqual(AUDIO_LINK_DAYS * DAY_MS);
    expect(expiresMs - now).toBeLessThan((AUDIO_LINK_DAYS + 1) * DAY_MS);
    expect(locked.path(15, now + 60_000)).toBe(locked.path(15, now));
  });

  it('refuses an expired, changed or missing signature', () => {
    const { exp, sig } = query(locked.path(15, now));

    expect(locked.verify(15, exp, sig, Number(exp) * 1000)).toBe(false);
    expect(locked.verify(15, exp, `${sig!.slice(0, -1)}A`, now)).toBe(false);
    expect(locked.verify(15, String(Number(exp) + 86400), sig, now)).toBe(false);
    expect(locked.verify(15, exp, undefined, now)).toBe(false);
    expect(locked.verify(15, undefined, sig, now)).toBe(false);
    expect(locked.verify(15, 'soon', sig, now)).toBe(false);
  });

  it('refuses a link signed with another secret', () => {
    const other = links({ APP_PASSWORD: 'a long password', AUTH_SECRET: 't'.repeat(32) });
    const { exp, sig } = query(other.path(15, now));

    expect(locked.verify(15, exp, sig, now)).toBe(false);
  });
});
