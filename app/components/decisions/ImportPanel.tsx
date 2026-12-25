"use client"

import { chunkTurns } from "@/lib/capture/chunk"
import { parseChat, type ParsedChat } from "@/lib/capture/parse"
import { redact } from "@/lib/capture/redact"
import type { DecisionSource } from "@/lib/decisions/types"
import { useRef, useState } from "react"
import { api, errorText } from "./api"
import { Button, Input, Label, panel, Textarea } from "./ui"

type Prepared = { chat: ParsedChat; removed: number; characters: number }

async function sha256(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")
}

export default function ImportPanel({ projectId, onDone }: { projectId: string; onDone: (saved: number) => void }) {
  const [pasted, setPasted] = useState("")
  const [prepared, setPrepared] = useState<Prepared | null>(null)
  const [title, setTitle] = useState("")
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  function prepare(raw: string, fallbackTitle: string) {
    setError(null)
    setNotice(null)
    const parsed = parseChat(raw, fallbackTitle)
    let removed = 0
    const turns = parsed.turns.map((turn) => {
      const result = redact(turn.text)
      removed += result.count
      return { ...turn, text: result.text }
    })
    if (!turns.length) {
      setPrepared(null)
      setError("No messages were found in this chat.")
      return
    }
    setPrepared({
      chat: { ...parsed, turns },
      removed,
      characters: turns.reduce((sum, turn) => sum + turn.text.length, 0),
    })
    setTitle(redact(parsed.title).text.slice(0, 200))
  }

  async function send() {
    if (!prepared) return
    setError(null)
    setNotice(null)
    setProgress({ done: 0, total: 1 })
    let saved = 0
    try {
      const { chat } = prepared
      const source = await api<DecisionSource>("/api/decisions/sources", "POST", {
        projectId,
        externalId: chat.externalId ?? (await sha256(chat.turns.map((t) => t.text).join("\n"))),
        title: title.trim() || "Untitled chat",
        tool: chat.tool,
      })
      const chunks = chunkTurns(chat.turns, source.turns_done, chat.tool)
      if (!chunks.length) {
        setNotice("This chat was already imported and has nothing new.")
        return
      }
      for (const [i, chunk] of chunks.entries()) {
        setProgress({ done: i, total: chunks.length })
        const result = await api<{ saved: number }>("/api/decisions/extract", "POST", { sourceId: source.id, ...chunk })
        saved += result.saved
      }
      setPrepared(null)
      setPasted("")
      onDone(saved)
    } catch (err) {
      setError(`${errorText(err)} What was read so far is saved. Choose “Find decisions” to continue.`)
    } finally {
      setProgress(null)
    }
  }

  if (prepared) {
    const { chat, removed, characters } = prepared
    return (
      <section className={`${panel} grid gap-4 p-5`}>
        <h2 className="text-lg font-semibold">Check before sending</h2>
        <Label text="Chat title">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} disabled={!!progress} />
        </Label>
        <ul className="list-inside list-disc text-sm leading-6 text-[var(--geist-gray-900)]">
          <li>{chat.turns.length.toLocaleString()} messages, {characters.toLocaleString()} characters</li>
          <li>Possible secrets or personal details removed: {removed.toLocaleString()}</li>
          {chat.tool === "claude-code" && <li>Tool output, file contents and hidden reasoning left out</li>}
          {chat.unreadable > 0 && <li>Lines skipped because they could not be read: {chat.unreadable.toLocaleString()}</li>}
        </ul>
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">See exactly what will be sent</summary>
          <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-[var(--geist-radius-sm)] border border-[var(--geist-gray-alpha-200)] bg-[var(--geist-background-100)] p-3 text-xs leading-5">
            {chat.turns.map((t) => (chat.tool === "text" ? t.text : `${t.role === "user" ? "User" : "Assistant"}: ${t.text}`)).join("\n\n")}
          </pre>
        </details>
        <p className="text-sm leading-6 text-[var(--geist-gray-800)]">
          The text goes to an AI provider to find decisions. Pylens keeps the decisions and their quotes, not the chat.
          Automatic removal can miss things, so check the text if the chat is sensitive.
        </p>
        {error && <p role="alert" className="text-sm text-[var(--geist-red-700)]">{error}</p>}
        {notice && <p role="status" className="text-sm">{notice}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={send} disabled={!!progress}>Find decisions</Button>
          <Button onClick={() => setPrepared(null)} disabled={!!progress}>Back</Button>
          {progress && (
            <p role="status" className="text-sm text-[var(--geist-gray-900)]">
              Reading part {progress.done + 1} of {progress.total}. Keep this page open.
            </p>
          )}
        </div>
      </section>
    )
  }

  return (
    <section className={`${panel} grid gap-5 p-5`}>
      <div>
        <h2 className="text-lg font-semibold">Import a chat</h2>
        <p className="mt-1 text-sm leading-6 text-[var(--geist-gray-800)]">
          Nothing is sent until you have checked it.
        </p>
      </div>
      <Label text="Paste a chat from any AI tool">
        <Textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={8} />
      </Label>
      {error && <p role="alert" className="text-sm text-[var(--geist-red-700)]">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" disabled={!pasted.trim()} onClick={() => prepare(pasted, "Pasted chat")}>Continue</Button>
        <Button onClick={() => fileRef.current?.click()}>Choose a file</Button>
        <input
          ref={fileRef}
          type="file"
          accept=".jsonl,.txt,.md"
          aria-label="Chat file"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ""
            if (file) prepare(await file.text(), file.name)
          }}
        />
      </div>
      <p className="text-sm leading-6 text-[var(--geist-gray-800)]">
        Claude Code saves its chats as .jsonl files in <code>~/.claude/projects</code>. Text and Markdown files also work.
      </p>
    </section>
  )
}
