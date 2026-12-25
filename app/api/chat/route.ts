import { ApiError, idSchema, parseBody, withUser } from "@/lib/api"
import { assertChatOwner, saveMessage, updateChatTitle } from "@/lib/db/chats"
import { getModelById } from "@/lib/models"
import { streamText, type ModelMessage } from "ai"
import { z } from "zod"

export const maxDuration = 60

const MAX_TOTAL_CHARS = 200_000

const bodySchema = z.object({
  modelId: z.string().min(1).max(100),
  chatId: idSchema.nullish(),
  messages: z
    .array(
      z.object({
        // No "system": clients must not be able to replace the system prompt.
        role: z.enum(["user", "assistant"]),
        parts: z.array(z.object({ type: z.string(), text: z.string().optional() })).max(200),
      })
    )
    .min(1)
    .max(200),
})

export const POST = withUser(async (req, userId) => {
  const { messages, modelId, chatId } = await parseBody(req, bodySchema)

  const modelConfig = getModelById(modelId)
  if (!modelConfig) throw new ApiError(400, "Unknown model")

  // Forward text only. File parts can carry URLs that the server would fetch (SSRF),
  // and tool parts would let a client forge tool results.
  const modelMessages: ModelMessage[] = messages
    .map(({ role, parts }) => ({
      role,
      content: parts.map((p) => (p.type === "text" ? (p.text ?? "") : "")).join(""),
    }))
    .filter((m) => m.content)

  const lastMessage = modelMessages.at(-1)
  if (lastMessage?.role !== "user") throw new ApiError(400, "The last message must be from the user")
  const totalChars = modelMessages.reduce((sum, m) => sum + m.content.length, 0)
  if (totalChars > MAX_TOTAL_CHARS) throw new ApiError(413, "Conversation is too long")

  if (chatId) {
    const userText = lastMessage.content as string
    await assertChatOwner(userId, chatId)
    await saveMessage(userId, chatId, "user", userText)
    // Use first user message as title if chat has no title yet
    if (modelMessages.filter((m) => m.role === "user").length === 1) {
      await updateChatTitle(userId, chatId, userText.slice(0, 80))
    }
  }

  const result = streamText({
    model: modelConfig.apiSdk(),
    messages: modelMessages,
    system: "You are a helpful AI assistant.",
    maxOutputTokens: 8192,
    onFinish: async ({ text }) => {
      if (chatId && text) {
        await saveMessage(userId, chatId, "assistant", text)
      }
    },
  })

  return result.toUIMessageStreamResponse()
}, "ai")
