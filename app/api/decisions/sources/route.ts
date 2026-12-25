import { parseBody, withUser } from "@/lib/api"
import { redact } from "@/lib/capture/redact"
import { openSource } from "@/lib/db/decisions"
import { sourceSchema } from "@/lib/decisions/schemas"

export const POST = withUser(async (req, userId) => {
  const input = await parseBody(req, sourceSchema)
  return Response.json(await openSource(userId, { ...input, title: redact(input.title).text }))
}, "write", { allowToken: true })
