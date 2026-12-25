import { createHash, randomBytes } from "node:crypto"
import { sql } from "./index"

export type AccessToken = { id: string; name: string; created_at: string; last_used_at: string | null }

let schemaReady: Promise<unknown> | null = null

function ensureSchema() {
  schemaReady ??= sql`
    CREATE TABLE IF NOT EXISTS access_tokens (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_used_at TIMESTAMPTZ
    )
  `.catch((err) => {
    schemaReady = null
    throw err
  })
  return schemaReady
}

// A plain hash is enough here: tokens are 256 random bits, so they cannot be guessed.
const hash = (token: string) => createHash("sha256").update(token).digest("hex")

export async function findTokenOwner(token: string): Promise<string | null> {
  if (!/^pylens_[A-Za-z0-9_-]{43}$/.test(token)) return null
  await ensureSchema()
  const rows = await sql`
    UPDATE access_tokens SET last_used_at = NOW() WHERE token_hash = ${hash(token)} RETURNING user_id
  `
  return rows[0]?.user_id ?? null
}

export async function listTokens(userId: string): Promise<AccessToken[]> {
  await ensureSchema()
  const rows = await sql`
    SELECT id, name, created_at, last_used_at FROM access_tokens
    WHERE user_id = ${userId} ORDER BY created_at DESC
  `
  return rows as AccessToken[]
}

/** Returns the token itself. It is shown once and only its hash is stored. */
export async function createToken(userId: string, name: string): Promise<{ token: string }> {
  await ensureSchema()
  const token = `pylens_${randomBytes(32).toString("base64url")}`
  await sql`INSERT INTO access_tokens (user_id, name, token_hash) VALUES (${userId}, ${name}, ${hash(token)})`
  return { token }
}

export async function deleteToken(userId: string, tokenId: string): Promise<boolean> {
  await ensureSchema()
  const rows = await sql`DELETE FROM access_tokens WHERE id = ${tokenId} AND user_id = ${userId} RETURNING id`
  return rows.length > 0
}
