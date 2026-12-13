import { z } from 'zod';

/**
 * Environment variables the backend needs. Copy `.env.example` to `.env`
 * and fill in `DATABASE_URL` before starting the app.
 */
export const envSchema = z.object({
  DATABASE_URL: z
    .string({
      error:
        'DATABASE_URL is missing: copy backend/.env.example to backend/.env and set mysql://user:password@localhost:3306/ta',
    })
    .trim()
    .min(
      1,
      'DATABASE_URL is empty: set it in backend/.env (mysql://user:password@localhost:3306/ta)',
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

  // Optional: with a key, word lookups ask Gemini for the part of speech, Vietnamese meaning,
  // example and synonyms; without one they use the free dictionary only.
  GEMINI_API_KEY: z.string().trim().default(''),
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-3.5-flash-lite'),

  // Optional: whisper.cpp for syncing transcripts automatically (scripts/install-whisper.ps1).
  // Paths are relative to backend/.
  WHISPER_CLI: z.string().trim().min(1).default('whisper/whisper-cli.exe'),
  WHISPER_MODEL: z.string().trim().min(1).default('whisper/ggml-base.en.bin'),
  WHISPER_THREADS: z.coerce.number().int().min(1).max(64).default(4),
});

export type Env = z.infer<typeof envSchema>;
