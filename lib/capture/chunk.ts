import type { ParsedChat, Turn } from "./parse"

export type Chunk = { fromTurn: number; throughTurn: number; text: string; at?: string }

export const MAX_CHUNK_CHARS = 24_000

/** Groups turns into requests, starting after the turns the server has already read. */
export function chunkTurns(turns: Turn[], turnsDone: number, tool: ParsedChat["tool"]): Chunk[] {
  const chunks: Chunk[] = []
  let current = null as Chunk | null
  for (let i = turnsDone; i < turns.length; i++) {
    const turn = turns[i]
    const text = tool === "text" ? turn.text : `${turn.role === "user" ? "User" : "Assistant"}: ${turn.text}`
    if (current && current.text.length + text.length + 2 > MAX_CHUNK_CHARS) {
      chunks.push(current)
      current = null
    }
    current = current
      ? { ...current, throughTurn: i + 1, text: `${current.text}\n\n${text}`, at: turn.at ?? current.at }
      : { fromTurn: i, throughTurn: i + 1, text, at: turn.at }
  }
  if (current) chunks.push(current)
  return chunks
}
