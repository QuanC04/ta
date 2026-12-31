import type { ConfigService } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/mysql2';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { createPool } from 'mysql2/promise';
import { resolve } from 'node:path';
import type { Env } from '../configs/env.js';

/** What mysql2 actually passes to the pool's 'connection' event. */
interface CallbackConnection {
  query(sql: string, callback: (error: unknown) => void): void;
}

export async function createDatabase(config: ConfigService<Env, true>) {
  const pool = createPool({ uri: config.get('DATABASE_URL', { infer: true }), timezone: 'Z' });
  // mysql2 reads and writes dates as UTC ('Z'); make every MySQL session UTC too,
  // so TIMESTAMP columns (and NOW() defaults) are not shifted by the server's time zone.
  // The handler runs before the new connection serves its first query. Despite the typings,
  // mysql2 emits the callback-style connection here, so query() takes a callback.
  pool.on('connection', (connection) => {
    (connection as unknown as CallbackConnection).query("SET time_zone = '+00:00'", () => undefined);
  });
  const db = drizzle({ client: pool });
  // Bring the schema up to date before the first request (single-instance app).
  await migrate(db, { migrationsFolder: resolve(process.cwd(), 'drizzle') });
  return { db };
}
