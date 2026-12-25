import { chunkTurns, MAX_CHUNK_CHARS } from "@/lib/capture/chunk"
import { MAX_TURN_CHARS, parseChat } from "@/lib/capture/parse"
import { redact } from "@/lib/capture/redact"
import { describe, expect, it } from "vitest"
import rawCases from "./redaction-cases.json"

// {fill:N} becomes N filler characters, so no realistic secrets are stored in the repository.
const cases: typeof rawCases = JSON.parse(
  JSON.stringify(rawCases).replace(/\{fill:(\d+)\}/g, (_, n) => "Zq7".repeat(n).slice(0, Number(n)))
)

describe("redact", () => {
  it.each(cases)("$name", ({ input, gone, kept }) => {
    const { text, count } = redact(input)
    for (const secret of gone) expect(text).not.toContain(secret)
    for (const part of kept) expect(text).toContain(part)
    expect(count > 0).toBe(gone.length > 0)
  })

  it("changes nothing the second time", () => {
    for (const { input } of cases) {
      const once = redact(input).text
      expect(redact(once)).toEqual({ text: once, count: 0 })
    }
  })

  it("stays fast on hostile input", () => {
    const started = performance.now()
    for (const s of ["a", "token", "a@", "a.", "eyJ", "-----BEGIN ", "secret ", "x://"]) redact(s.repeat(48_000 / s.length))
    expect(performance.now() - started).toBeLessThan(2000)
  })
})

const line = (record: object) => JSON.stringify(record)
const user = (uuid: string, content: unknown, extra = {}) =>
  line({ type: "user", uuid, sessionId: "s1", timestamp: "2026-01-02T03:04:05Z", message: { content }, ...extra })

describe("parseChat", () => {
  it("keeps only what was said in a Claude Code chat", () => {
    const chat = parseChat(
      [
        line({ type: "ai-title", aiTitle: "My chat", sessionId: "s1" }),
        user("1", "Use Postgres<system-reminder>HIDDEN</system-reminder><browser_instruction>HIDDEN</browser_instruction>"),
        user("1", "Use Postgres"),
        line({ type: "assistant", uuid: "2", message: { content: [
          { type: "thinking", thinking: "HIDDEN" },
          { type: "text", text: "Done" },
          { type: "tool_use", input: { command: "HIDDEN" } },
        ] } }),
        user("3", [{ type: "tool_result", content: "HIDDEN" }]),
        user("4", "HIDDEN", { isSidechain: true }),
        user("5", "HIDDEN", { isMeta: true }),
        "{broken",
      ].join("\n"),
      "file.jsonl"
    )
    expect(chat).toMatchObject({ externalId: "s1", title: "My chat", tool: "claude-code", unreadable: 1 })
    expect(chat.turns.map((t) => t.text)).toEqual(["Use Postgres", "Done"])
  })

  it("treats anything else as plain text", () => {
    expect(parseChat("You said: hi", "t")).toMatchObject({ tool: "text", externalId: null, turns: [{ text: "You said: hi" }] })
    expect(parseChat('{"some":"json"}', "t").tool).toBe("text")
    expect(parseChat("  ", "t").turns).toEqual([])
  })
})

describe("chunkTurns", () => {
  it("covers every turn once, within the size limit", () => {
    const { turns } = parseChat("word ".repeat(30_000), "t")
    expect(turns.length).toBeGreaterThan(5)
    expect(turns.every((t) => t.text.length <= MAX_TURN_CHARS)).toBe(true)
    const chunks = chunkTurns(turns, 0, "text")
    expect(chunks[0].fromTurn).toBe(0)
    chunks.slice(1).forEach((c, i) => expect(c.fromTurn).toBe(chunks[i].throughTurn))
    expect(chunks.at(-1)!.throughTurn).toBe(turns.length)
    expect(chunks.every((c) => c.text.length <= MAX_CHUNK_CHARS)).toBe(true)
  })

  it("continues after the turns that were already read", () => {
    const turns = ["a", "b", "c"].map((text) => ({ role: "user" as const, text }))
    expect(chunkTurns(turns, 2, "claude-code")).toEqual([{ fromTurn: 2, throughTurn: 3, text: "User: c", at: undefined }])
    expect(chunkTurns(turns, 3, "claude-code")).toEqual([])
  })
})
