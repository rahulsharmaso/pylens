import { idSchema, parse, parseBody, withUser } from "@/lib/api"
import { createProject, getFactoryState } from "@/lib/db/factory"
import { createProjectSchema } from "@/lib/factory/schemas"

export const GET = withUser(async (req, userId) => {
  const projectId = new URL(req.url).searchParams.get("projectId")
  return Response.json(await getFactoryState(userId, projectId ? parse(idSchema, projectId) : undefined))
})

export const POST = withUser(async (req, userId) => {
  const { name, description } = await parseBody(req, createProjectSchema)
  const project = await createProject(userId, name, description)
  return Response.json(await getFactoryState(userId, project.id))
}, "write")
