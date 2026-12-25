import { idSchema, parse, withUser } from "@/lib/api"
import { deleteChat, getChatMessages } from "@/lib/db/chats"

type Params = { chatId: string }

export const GET = withUser<Params>(async (_req, userId, { chatId }) =>
  Response.json(await getChatMessages(userId, parse(idSchema, chatId)))
)

export const DELETE = withUser<Params>(async (_req, userId, { chatId }) => {
  await deleteChat(userId, parse(idSchema, chatId))
  return Response.json({ success: true })
}, "write")
