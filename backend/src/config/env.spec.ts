import { envSchema } from './env.js';

const base = { DATABASE_URL: 'mysql://user:pw@localhost:3306/ta' };
const r2 = { R2_ACCOUNT_ID: 'acc', R2_ACCESS_KEY_ID: 'id', R2_SECRET_ACCESS_KEY: 'secret', R2_BUCKET: 'ta-audio' };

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
