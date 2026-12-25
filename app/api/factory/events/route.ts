import { idSchema, parseBody, withUser } from "@/lib/api"
import { createAgentEvent, getProject } from "@/lib/db/factory"
import { z } from "zod"

const eventSchema = z.object({
  projectId: idSchema,
  text: z.string().trim().min(1).max(10_000),
})

export const POST = withUser(async (req, userId) => {
  const { projectId, text } = await parseBody(req, eventSchema)
  const project = await getProject(userId, projectId)
  // Clients can only post as the user; "agent" events are written by the server.
  return Response.json(await createAgentEvent(project.id, "user", text))
}, "write")
