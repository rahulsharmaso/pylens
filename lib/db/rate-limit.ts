import { sql } from "./index"

let ready: Promise<unknown> | null = null

function ensureSchema() {
  ready ??= sql`
    CREATE TABLE IF NOT EXISTS api_rate_limits (
      user_id TEXT NOT NULL,
      bucket TEXT NOT NULL,
      window_start TIMESTAMPTZ NOT NULL,
      count INT NOT NULL,
      PRIMARY KEY (user_id, bucket)
    )
  `.catch((err) => {
    ready = null
    throw err
  })
  return ready
}

/** Fixed-window counter kept in Postgres so it holds across serverless instances. */
export async function consumeRateLimit(
  userId: string,
  bucket: string,
  max: number,
  windowSeconds: number
): Promise<boolean> {
  await ensureSchema()
  const rows = await sql`
    INSERT INTO api_rate_limits AS r (user_id, bucket, window_start, count)
    VALUES (${userId}, ${bucket}, NOW(), 1)
    ON CONFLICT (user_id, bucket) DO UPDATE SET
      count = CASE WHEN r.window_start < NOW() - make_interval(secs => ${windowSeconds}) THEN 1 ELSE r.count + 1 END,
      window_start = CASE WHEN r.window_start < NOW() - make_interval(secs => ${windowSeconds}) THEN NOW() ELSE r.window_start END
    RETURNING count
  `
  return Number(rows[0].count) <= max
}
