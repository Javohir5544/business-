import "server-only";
import { db } from "./db";

/** Fixed-window limiter stored in Postgres so it holds across instances. */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<boolean> {
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowSec * 1000);
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO rate_limits (key, count, "resetAt") VALUES (${key}, 1, ${resetAt})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits."resetAt" < ${now} THEN 1 ELSE rate_limits.count + 1 END,
      "resetAt" = CASE WHEN rate_limits."resetAt" < ${now} THEN ${resetAt} ELSE rate_limits."resetAt" END
    RETURNING count`;
  return (rows[0]?.count ?? 0) <= limit;
}
