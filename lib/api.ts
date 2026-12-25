import { auth } from "@/auth"
import { findTokenOwner } from "@/lib/db/tokens"
import { consumeRateLimit } from "@/lib/db/rate-limit"
import { z } from "zod"

/** An error whose message is safe to show to the client. */
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

const LIMITS = {
  // Calls that spend AI provider credits
  ai: { max: 60, windowSeconds: 60 * 60 },
  write: { max: 120, windowSeconds: 60 },
}

export const idSchema = z.guid()

type Context<P> = { params: Promise<P> }

async function getUserId(req: Request, allowToken: boolean): Promise<string | null> {
  const header = req.headers.get("authorization")
  if (allowToken && header?.startsWith("Bearer ")) return findTokenOwner(header.slice(7).trim())
  const session = await auth()
  return session?.user?.id ?? null
}

/**
 * Wraps a route handler with authentication, rate limiting and safe error responses.
 * Personal access tokens work only on routes that set `allowToken`.
 */
export function withUser<P = Record<string, never>>(
  handler: (req: Request, userId: string, params: P) => Promise<Response>,
  limit?: keyof typeof LIMITS,
  { allowToken = false } = {}
) {
  return async (req: Request, { params }: Context<P>): Promise<Response> => {
    try {
      const userId = await getUserId(req, allowToken)
      if (!userId) throw new ApiError(401, "Unauthorized")

      if (limit) {
        const { max, windowSeconds } = LIMITS[limit]
        if (!(await consumeRateLimit(userId, limit, max, windowSeconds))) {
          throw new ApiError(429, "Too many requests. Please try again later.")
        }
      }

      return await handler(req, userId, await params)
    } catch (err) {
      if (err instanceof ApiError) {
        return Response.json({ error: err.message }, { status: err.status })
      }
      console.error(`Error in ${req.method} ${new URL(req.url).pathname}:`, err)
      return Response.json({ error: "Internal server error" }, { status: 500 })
    }
  }
}

export function parse<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value)
  if (result.success) return result.data
  const issue = result.error.issues[0]
  const path = issue.path.join(".")
  throw new ApiError(400, path ? `${path}: ${issue.message}` : issue.message)
}

export async function parseBody<T extends z.ZodType>(req: Request, schema: T): Promise<z.output<T>> {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    throw new ApiError(400, "Invalid JSON body")
  }
  return parse(schema, body)
}
