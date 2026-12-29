import { envSchema } from './env.js';

const base = { DATABASE_URL: 'mysql://user:pw@localhost:3306/ta' };
const r2 = { R2_ACCOUNT_ID: 'acc', R2_ACCESS_KEY_ID: 'id', R2_SECRET_ACCESS_KEY: 'secret', R2_BUCKET: 'ta-audio' };

describe('envSchema: Vilao', () => {
  it('keeps Gemini-only installs working and defaults to the official Luna model', () => {
    expect(envSchema.parse({ ...base, GEMINI_API_KEY: 'key' })).toMatchObject({
      VILAO_API_KEY: '', VILAO_BASE_URL: '', VILAO_MODEL: 'vgpt/gpt-5.6-luna',
    });
    expect(envSchema.safeParse({ ...base, VILAO_API_KEY: 'key', VILAO_BASE_URL: 'https://example.com/v1' }).success).toBe(true);
  });

  it.each(['', 'http://example.com', 'https://example.com/v1?key=bad'])('rejects an unsafe or missing key endpoint: %s', (url) => {
    const result = envSchema.safeParse({ ...base, VILAO_API_KEY: 'key', VILAO_BASE_URL: url });
    expect(result.error?.issues[0].path).toEqual(['VILAO_BASE_URL']);
  });
});

describe('envSchema: R2 settings', () => {
  it('keeps MP3s on disk when no R2 setting is filled in', () => {
    const env = envSchema.parse(base);
    expect(env.R2_BUCKET).toBe('');
  });

  it('accepts all four R2 settings', () => {
    expect(envSchema.parse({ ...base, ...r2 })).toMatchObject(r2);
  });

  it('refuses a half-filled R2 setup, naming what is missing', () => {
    const result = envSchema.safeParse({ ...base, R2_BUCKET: 'ta-audio', R2_ACCOUNT_ID: 'acc' });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toContain('R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY');
  });
});

describe('envSchema: Workers AI settings', () => {
  it('uses whisper-large-v3-turbo, with the account of R2 when none of its own is set', () => {
    expect(envSchema.parse({ ...base, ...r2, WORKERS_AI_TOKEN: 'token' })).toMatchObject({
      WORKERS_AI_MODEL: '@cf/openai/whisper-large-v3-turbo',
      WORKERS_AI_ACCOUNT_ID: '',
    });
    expect(envSchema.safeParse({ ...base, WORKERS_AI_TOKEN: 'token', WORKERS_AI_ACCOUNT_ID: 'acc' }).success).toBe(true);
  });

  it('refuses a token without any Cloudflare account', () => {
    const result = envSchema.safeParse({ ...base, WORKERS_AI_TOKEN: 'token' });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toContain('WORKERS_AI_ACCOUNT_ID');
  });
});

describe('envSchema: the lock', () => {
  const secret = 'x'.repeat(32);

  it('leaves the API open without APP_PASSWORD', () => {
    expect(envSchema.parse(base)).toMatchObject({ APP_PASSWORD: '', AUTH_SECRET: '' });
  });

  it('accepts a password with a secret of 32 bytes or more', () => {
    expect(envSchema.safeParse({ ...base, APP_PASSWORD: 'a long password', AUTH_SECRET: secret }).success).toBe(true);
  });

  it('refuses a short password', () => {
    const result = envSchema.safeParse({ ...base, APP_PASSWORD: 'short', AUTH_SECRET: secret });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toContain('APP_PASSWORD is too short');
  });

  it('refuses a password without a long enough secret, saying how to make one', () => {
    const result = envSchema.safeParse({ ...base, APP_PASSWORD: 'a long password', AUTH_SECRET: 'x'.repeat(31) });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toContain('randomBytes(32)');
  });
});
