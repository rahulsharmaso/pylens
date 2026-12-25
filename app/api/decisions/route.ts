import { idSchema, parse, parseBody, withUser } from "@/lib/api"
import { createDecision, listDecisions } from "@/lib/db/decisions"
import { createDecisionSchema } from "@/lib/decisions/schemas"

export const GET = withUser(async (req, userId) => {
  const projectId = parse(idSchema, new URL(req.url).searchParams.get("projectId"))
  return Response.json(await listDecisions(userId, projectId))
})

export const POST = withUser(async (req, userId) => {
  const input = await parseBody(req, createDecisionSchema)
  return Response.json(await createDecision(userId, input))
}, "write")
