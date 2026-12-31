/** MySQL error codes we map to HTTP answers. */
export const MYSQL_DUPLICATE = 'ER_DUP_ENTRY';
export const MYSQL_MISSING_PARENT = 'ER_NO_REFERENCED_ROW_2';

/** Drizzle wraps the mysql2 error: walk the causes and return the first MySQL code found. */
export function mysqlErrorCode(error: unknown): string | undefined {
  for (let e = error as { code?: unknown; cause?: unknown } | undefined; e; e = e.cause as typeof e) {
    if (typeof e.code === 'string' && e.code.startsWith('ER_')) return e.code;
  }
  return undefined;
}
