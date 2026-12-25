import { idSchema, parse, parseBody, withUser } from "@/lib/api"
import { updateDecision } from "@/lib/db/decisions"
import { updateDecisionSchema } from "@/lib/decisions/schemas"

type Params = { decisionId: string }

export const PATCH = withUser<Params>(async (req, userId, { decisionId }) => {
  const input = await parseBody(req, updateDecisionSchema)
  return Response.json(await updateDecision(userId, parse(idSchema, decisionId), input))
}, "write")
