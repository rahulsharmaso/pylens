import { parseBody, withUser } from "@/lib/api"
import { createProject, listProjects } from "@/lib/db/factory"
import { createProjectSchema } from "@/lib/factory/schemas"

export const GET = withUser(
  async (_req, userId) => Response.json({ projects: await listProjects(userId) }),
  undefined,
  { allowToken: true }
)

export const POST = withUser(async (req, userId) => {
  const { name, description } = await parseBody(req, createProjectSchema)
  return Response.json(await createProject(userId, name, description))
}, "write")
