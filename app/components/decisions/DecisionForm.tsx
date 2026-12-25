"use client"

import type { Decision } from "@/lib/decisions/types"
import { useState } from "react"
import { errorText } from "./api"
import { Button, Input, Label, Textarea } from "./ui"

export type DecisionInput = {
  title: string
  decision: string
  reason: string
  rejectedOptions: string[]
  consequence: string | null
}

export default function DecisionForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Decision
  submitLabel: string
  onSubmit: (input: DecisionInput) => Promise<void>
  onCancel: () => void
}) {
  const [title, setTitle] = useState(initial?.title ?? "")
  const [decision, setDecision] = useState(initial?.decision ?? "")
  const [reason, setReason] = useState(initial?.reason ?? "")
  const [rejected, setRejected] = useState(initial?.rejected_options.join("\n") ?? "")
  const [consequence, setConsequence] = useState(initial?.consequence ?? "")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await onSubmit({
        title: title.trim(),
        decision: decision.trim(),
        reason: reason.trim(),
        rejectedOptions: rejected.split("\n").map((line) => line.trim()).filter(Boolean),
        consequence: consequence.trim() || null,
      })
    } catch (err) {
      setError(errorText(err))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Label text="Title">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} autoFocus />
      </Label>
      <Label text="What was decided">
        <Textarea value={decision} onChange={(e) => setDecision(e.target.value)} required maxLength={4000} rows={2} />
      </Label>
      <Label text="Why">
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={4000} rows={2} />
      </Label>
      <Label text="Options you turned down, one per line">
        <Textarea value={rejected} onChange={(e) => setRejected(e.target.value)} rows={2} />
      </Label>
      <Label text="What follows from it">
        <Textarea value={consequence} onChange={(e) => setConsequence(e.target.value)} maxLength={4000} rows={2} />
      </Label>
      {error && <p role="alert" className="text-sm text-[var(--geist-red-700)]">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={saving}>{submitLabel}</Button>
        <Button onClick={onCancel} disabled={saving}>Cancel</Button>
      </div>
    </form>
  )
}
