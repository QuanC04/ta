import { defineConfig } from 'drizzle-kit';

// `npx drizzle-kit generate --name=<change>` writes SQL migrations to ./drizzle
// (no database needed). The app applies them itself at startup.
export default defineConfig({
  dialect: 'mysql',
  schema: './src/database/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '',
  },
});
