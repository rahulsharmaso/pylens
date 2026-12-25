import { z } from "zod"

const name = z.string().trim().min(1, "Workspace name is required").max(120)
const description = z.string().trim().max(2000)

export const createProjectSchema = z.object({ name, description: description.optional() })

export const updateProjectSchema = z.object({
  name: name.optional(),
  description: description.nullable().optional(),
})
