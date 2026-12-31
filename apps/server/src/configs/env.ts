import { z } from 'zod';

const R2_SETTINGS = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'] as const;

/** Anyone can try passwords against a public backend: short ones fall quickly. */
export const MIN_PASSWORD_LENGTH = 10;
/** HS256 needs a key at least as long as its hash. */
export const MIN_AUTH_SECRET_BYTES = 32;

/**
 * Environment variables the backend needs. Copy `.env.example` to `.env`
 * and fill in `DATABASE_URL` before starting the app.
 */
export const envSchema = z.object({
  DATABASE_URL: z
    .string({
      error:
        'DATABASE_URL is missing: copy apps/server/.env.example to apps/server/.env and set mysql://user:password@localhost:3306/ta',
    })
    .trim()
    .min(
      1,
      'DATABASE_URL is empty: set it in apps/server/.env (mysql://user:password@localhost:3306/ta)',
    )
    .refine(
      (value) => value.startsWith('mysql://'),
      'DATABASE_URL must start with mysql://',
    ),
  PORT: z.coerce.number().int().positive().default(3000),
  UPLOAD_DIR: z.string().trim().min(1).default('uploads'),
  MAX_UPLOAD_MB: z.coerce.number().positive().default(200),
  CORS_ORIGIN:
    z.string().trim().min(1).default('http://localhost:3001') ||
    'https://frontend-zeta-azure-quc5tj0ep7.vercel.app/',

  // Optional AI providers, in order of preference for lookups and translations.
  VILAO_API_KEY: z.string().trim().default(''),
  VILAO_BASE_URL: z.string().trim().default(''),
  VILAO_MODEL: z.string().trim().min(1).default('vgpt/gpt-5.6-luna'),
  GEMINI_API_KEY: z.string().trim().default(''),
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-3.5-flash-lite'),

  // Optional: whisper.cpp for syncing transcripts automatically (scripts/install-whisper.ps1).
  // Paths are relative to apps/server/.
  WHISPER_CLI: z.string().trim().min(1).default('whisper/whisper-cli.exe'),
  WHISPER_MODEL: z.string().trim().min(1).default('whisper/ggml-base.en.bin'),
  WHISPER_THREADS: z.coerce.number().int().min(1).max(64).default(4),

  // Optional: a Cloudflare R2 bucket for the MP3s. With all four set, uploads go to the bucket and
  // the browser plays them from signed links; with none, MP3s stay on disk in UPLOAD_DIR.
  R2_ACCOUNT_ID: z.string().trim().default(''),
  R2_ACCESS_KEY_ID: z.string().trim().default(''),
  R2_SECRET_ACCESS_KEY: z.string().trim().default(''),
  R2_BUCKET: z.string().trim().default(''),

  // Optional: Whisper on Cloudflare Workers AI instead of whisper.cpp on this machine. With a token
  // (Workers AI Read + Edit), syncing and transcribing go to Cloudflare; the account defaults to R2's.
  WORKERS_AI_TOKEN: z.string().trim().default(''),
  WORKERS_AI_ACCOUNT_ID: z.string().trim().default(''),
  WORKERS_AI_MODEL: z.string().trim().min(1).default('@cf/openai/whisper-large-v3-turbo'),

  // Optional but needed on any backend others can reach (Render): with a password, every route
  // asks for the token POST /auth/login gives for it. AUTH_SECRET signs the tokens and the audio
  // links (32+ bytes: `node -e "console.log(crypto.randomBytes(32).toString('base64'))"`).
  // Without APP_PASSWORD the API is open, as on a PC only this machine can reach.
  APP_PASSWORD: z.string().default(''),
  AUTH_SECRET: z.string().trim().default(''),
}).superRefine((env, ctx) => {
  if (env.VILAO_API_KEY) {
    const url = URL.parse(env.VILAO_BASE_URL);
    if (!url || url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
      ctx.addIssue({
        code: 'custom',
        path: ['VILAO_BASE_URL'],
        message: 'VILAO_API_KEY needs VILAO_BASE_URL: copy the HTTPS endpoint from Vilao API Keys',
      });
    }
  }
  if (env.APP_PASSWORD !== '' && env.APP_PASSWORD.length < MIN_PASSWORD_LENGTH) {
    ctx.addIssue({
      code: 'custom',
      path: ['APP_PASSWORD'],
      message: `APP_PASSWORD is too short: use at least ${MIN_PASSWORD_LENGTH} characters`,
    });
  }
  if (env.APP_PASSWORD !== '' && Buffer.byteLength(env.AUTH_SECRET) < MIN_AUTH_SECRET_BYTES) {
    ctx.addIssue({
      code: 'custom',
      path: ['AUTH_SECRET'],
      message: `APP_PASSWORD needs AUTH_SECRET of at least ${MIN_AUTH_SECRET_BYTES} bytes: node -e "console.log(crypto.randomBytes(32).toString('base64'))"`,
    });
  }
  if (env.WORKERS_AI_TOKEN !== '' && env.WORKERS_AI_ACCOUNT_ID === '' && env.R2_ACCOUNT_ID === '') {
    ctx.addIssue({
      code: 'custom',
      path: ['WORKERS_AI_ACCOUNT_ID'],
      message: 'WORKERS_AI_TOKEN needs the Cloudflare account: set WORKERS_AI_ACCOUNT_ID (or R2_ACCOUNT_ID)',
    });
  }
  const missing = R2_SETTINGS.filter((name) => env[name] === '');
  if (missing.length > 0 && missing.length < R2_SETTINGS.length) {
    ctx.addIssue({
      code: 'custom',
      path: [missing[0]],
      message: `R2 is only partly set up: fill in ${missing.join(', ')} in apps/server/.env, or clear every R2_* value to keep MP3s on disk`,
    });
  }
});

export type Env = z.infer<typeof envSchema>;
