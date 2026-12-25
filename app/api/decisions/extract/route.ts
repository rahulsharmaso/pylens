import { ApiError, parseBody, withUser } from "@/lib/api"
import { redact } from "@/lib/capture/redact"
import { getSourceForExtract, saveDrafts } from "@/lib/db/decisions"
import { draftDecisions } from "@/lib/decisions/extract"
import { extractSchema } from "@/lib/decisions/schemas"

export const maxDuration = 60

export const POST = withUser(async (req, userId) => {
  const input = await parseBody(req, extractSchema)
  const source = await getSourceForExtract(userId, input.sourceId)
  if (source.turnsDone !== input.fromTurn) {
    throw new ApiError(409, "This part of the chat was already read. Import the chat again to continue.")
  }

  // The sender redacts first. Doing it again here covers clients that did not.
  const text = redact(input.text).text
  const { drafts, dropped } = await draftDecisions(text, source.titles)
  const saved = await saveDrafts(input.sourceId, input.fromTurn, input.throughTurn, drafts, input.at)
  return Response.json({ saved, dropped })
}, "ai", { allowToken: true })
