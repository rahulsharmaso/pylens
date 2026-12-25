import { ApiError } from "@/lib/api"
import { sql } from "./index"

export type Chat = {
  id: string
  title: string | null
  model_id: string | null
  created_at: string
  updated_at: string
}

export type Message = {
  id: string
  chat_id: string
  role: "user" | "assistant"
  content: string
  created_at: string
}

let schemaReady: Promise<void> | null = null

function ensureChatSchema() {
  schemaReady ??= createChatSchema().catch((err) => {
    schemaReady = null
    throw err
  })
  return schemaReady
}

async function createChatSchema() {
  await sql`
    CREATE TABLE IF NOT EXISTS chats (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id TEXT,
      title TEXT,
      model_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS messages (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      chat_id UUID NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  // Rows from before ownership existed keep a NULL user_id and are visible to nobody.
  await sql`ALTER TABLE chats ADD COLUMN IF NOT EXISTS user_id TEXT`
  await sql`CREATE INDEX IF NOT EXISTS chats_user_id_idx ON chats (user_id, updated_at DESC)`
}

/** Throws a 404 unless the chat exists and belongs to the user. */
export async function assertChatOwner(userId: string, chatId: string): Promise<void> {
  await ensureChatSchema()
  const rows = await sql`SELECT 1 FROM chats WHERE id = ${chatId} AND user_id = ${userId}`
  if (!rows[0]) throw new ApiError(404, "Chat not found")
}

export async function createChat(userId: string, modelId: string, title?: string): Promise<Chat> {
  await ensureChatSchema()
  const rows = await sql`
    INSERT INTO chats (user_id, model_id, title)
    VALUES (${userId}, ${modelId}, ${title ?? null})
    RETURNING id, title, model_id, created_at, updated_at
  `
  return rows[0] as Chat
}

export async function updateChatTitle(userId: string, chatId: string, title: string): Promise<void> {
  await ensureChatSchema()
  await sql`
    UPDATE chats SET title = ${title}, updated_at = NOW()
    WHERE id = ${chatId} AND user_id = ${userId}
  `
}

export async function listChats(userId: string): Promise<Chat[]> {
  await ensureChatSchema()
  const rows = await sql`
    SELECT id, title, model_id, created_at, updated_at FROM chats
    WHERE user_id = ${userId}
    ORDER BY updated_at DESC LIMIT 50
  `
  return rows as Chat[]
}

export async function deleteChat(userId: string, chatId: string): Promise<void> {
  await assertChatOwner(userId, chatId)
  await sql`DELETE FROM messages WHERE chat_id = ${chatId}`
  await sql`DELETE FROM chats WHERE id = ${chatId} AND user_id = ${userId}`
}

export async function saveMessage(
  userId: string,
  chatId: string,
  role: "user" | "assistant",
  content: string
): Promise<Message> {
  await assertChatOwner(userId, chatId)
  const rows = await sql`
    INSERT INTO messages (chat_id, role, content)
    VALUES (${chatId}, ${role}, ${content})
    RETURNING *
  `
  await sql`UPDATE chats SET updated_at = NOW() WHERE id = ${chatId}`
  return rows[0] as Message
}

export async function getChatMessages(userId: string, chatId: string): Promise<Message[]> {
  await assertChatOwner(userId, chatId)
  const rows = await sql`
    SELECT * FROM messages WHERE chat_id = ${chatId} ORDER BY created_at ASC
  `
  return rows as Message[]
}
