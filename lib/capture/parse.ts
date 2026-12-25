export type Turn = { role: "user" | "assistant"; text: string; at?: string }

export type ParsedChat = {
  /** Stable per chat, so importing a longer version continues where it stopped. */
  externalId: string | null
  title: string
  tool: "claude-code" | "text"
  turns: Turn[]
  /** Lines that could not be read. Shown to the user rather than hidden. */
  unreadable: number
}

export const MAX_TURN_CHARS = 20_000

const NOISE = /<(system-reminder|browser_instruction|ide_selection|ide_opened_file|local-command-stdout|local-command-caveat|command-name|command-message|command-args|task-notification)>[\s\S]*?<\/\1>/g

export function parseChat(raw: string, fallbackTitle: string): ParsedChat {
  return parseClaudeCode(raw, fallbackTitle) ?? parseText(raw, fallbackTitle)
}

function parseClaudeCode(raw: string, fallbackTitle: string): ParsedChat | null {
  const lines = raw.split("\n").filter((line) => line.trim())
  if (!lines[0]?.trimStart().startsWith("{")) return null

  const turns: Turn[] = []
  const seen = new Set<string>()
  let title: string | null = null
  let externalId: string | null = null
  let unreadable = 0
  let recognized = false

  for (const line of lines) {
    let record
    try {
      record = JSON.parse(line)
    } catch {
      unreadable++
      continue
    }
    if (!record || typeof record !== "object") continue
    if (record.type === "ai-title" && typeof record.aiTitle === "string") title = record.aiTitle
    if (record.type !== "user" && record.type !== "assistant") continue
    if (!record.message) continue
    recognized = true
    if (typeof record.sessionId === "string") externalId ??= record.sessionId
    // Sub-agent traffic and injected context are not part of the conversation.
    if (record.isSidechain || record.isMeta) continue
    if (record.uuid) {
      if (seen.has(record.uuid)) continue
      seen.add(record.uuid)
    }
    const text = messageText(record.message.content)
    if (text) pushTurn(turns, { role: record.type, text, at: record.timestamp })
  }

  if (!recognized) return null
  return { externalId, title: title ?? fallbackTitle, tool: "claude-code", turns, unreadable }
}

/** Keeps spoken text only: no tool calls, tool output, files or reasoning. */
function messageText(content: unknown): string {
  const parts = typeof content === "string" ? [content] : Array.isArray(content)
    ? content.filter((p) => p?.type === "text" && typeof p.text === "string").map((p) => p.text as string)
    : []
  return parts.join("\n").replace(NOISE, "").trim()
}

function parseText(raw: string, fallbackTitle: string): ParsedChat {
  const turns: Turn[] = []
  if (raw.trim()) pushTurn(turns, { role: "user", text: raw.trim() })
  return { externalId: null, title: fallbackTitle, tool: "text", turns, unreadable: 0 }
}

/** Splits very long messages so that every turn fits in one request. */
function pushTurn(turns: Turn[], turn: Turn) {
  let rest = turn.text
  while (rest.length > MAX_TURN_CHARS) {
    const newline = rest.lastIndexOf("\n", MAX_TURN_CHARS)
    const cut = newline > MAX_TURN_CHARS / 2 ? newline : MAX_TURN_CHARS
    turns.push({ ...turn, text: rest.slice(0, cut) })
    rest = rest.slice(cut).trimStart()
  }
  if (rest) turns.push({ ...turn, text: rest })
}
