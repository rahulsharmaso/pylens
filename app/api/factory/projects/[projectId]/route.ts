import { idSchema, parse, parseBody, withUser } from "@/lib/api"
import { deleteProject, updateProject } from "@/lib/db/factory"
import { updateProjectSchema } from "@/lib/factory/schemas"

type Params = { projectId: string }

export const PATCH = withUser<Params>(async (req, userId, { projectId }) => {
  const input = await parseBody(req, updateProjectSchema)
  return Response.json(await updateProject(userId, parse(idSchema, projectId), input))
}, "write")

export const DELETE = withUser<Params>(async (_req, userId, { projectId }) => {
  await deleteProject(userId, parse(idSchema, projectId))
  return new Response(null, { status: 204 })
}, "write")
