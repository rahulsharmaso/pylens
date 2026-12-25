import { parseBody, withUser } from "@/lib/api"
import { createChat, listChats } from "@/lib/db/chats"
import { z } from "zod"

const createSchema = z.object({
  modelId: z.string().min(1).max(100),
  title: z.string().trim().max(200).optional(),
})

export const GET = withUser(async (_req, userId) => Response.json(await listChats(userId)))

export const POST = withUser(async (req, userId) => {
  const { modelId, title } = await parseBody(req, createSchema)
  return Response.json(await createChat(userId, modelId, title))
}, "write")
