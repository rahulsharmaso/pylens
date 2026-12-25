import { parseBody, withUser } from "@/lib/api"
import { createToken, listTokens } from "@/lib/db/tokens"
import { z } from "zod"

const createSchema = z.object({ name: z.string().trim().min(1).max(80) })

// These routes need a signed-in session: a token cannot create or list tokens.
export const GET = withUser(async (_req, userId) => Response.json({ tokens: await listTokens(userId) }))

export const POST = withUser(async (req, userId) => {
  const { name } = await parseBody(req, createSchema)
  return Response.json(await createToken(userId, name))
}, "write")
