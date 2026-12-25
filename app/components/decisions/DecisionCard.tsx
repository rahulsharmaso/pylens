"use client"

import type { Decision } from "@/lib/decisions/types"
import { useState } from "react"
import { errorText } from "./api"
import DecisionForm, { type DecisionInput } from "./DecisionForm"
import { Button, panel } from "./ui"

// A fixed locale and time zone, so the server and the browser render the same text.
const formatDate = (value: string) => new Date(value).toLocaleDateString("en", { dateStyle: "medium", timeZone: "UTC" })

type Update = Partial<DecisionInput> & { status?: Decision["status"]; replacedBy?: string | null }

export default function DecisionCard({
  decision,
  sourceTitle,
  replacement,
  candidates = [],
  onUpdate,
}: {
  decision: Decision
  sourceTitle?: string
  replacement?: Decision
  /** Approved decisions that could replace this one. */
  candidates?: Decision[]
  /** Leave out to show the decision without any controls. */
  onUpdate?: (update: Update) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isDraft = decision.status === "draft"

  async function run(update: Update) {
    setBusy(true)
    setError(null)
    try {
      await onUpdate?.(update)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  if (editing && onUpdate) {
    return (
      <article className={`${panel} p-5`}>
        <DecisionForm
          initial={decision}
          submitLabel={isDraft ? "Save and approve" : "Save"}
          onCancel={() => setEditing(false)}
          onSubmit={async (input) => {
            await onUpdate(isDraft ? { ...input, status: "approved" } : input)
            setEditing(false)
          }}
        />
      </article>
    )
  }

  return (
    <article className={`${panel} p-5 ${replacement ? "opacity-70" : ""}`}>
      <p className="text-xs text-[var(--geist-gray-800)]">
        <time dateTime={decision.decided_at}>{formatDate(decision.decided_at)}</time>
        {" · "}
        {sourceTitle ?? "Added by hand"}
      </p>
      <h3 className={`mt-1 text-base font-semibold ${replacement ? "line-through" : ""}`}>{decision.title}</h3>
      {replacement && <p className="mt-1 text-sm text-[var(--geist-blue-700)]">Replaced by: {replacement.title}</p>}
      <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{decision.decision}</p>

      <dl className="mt-3 grid gap-3 text-sm leading-6">
        <Detail term="Why" text={decision.reason || "No reason was given."} muted={!decision.reason} />
        {decision.rejected_options.length > 0 && (
          <div>
            <dt className="font-medium text-[var(--geist-gray-800)]">Turned down</dt>
            <dd>
              <ul className="list-inside list-disc">
                {decision.rejected_options.map((option, i) => <li key={i}>{option}</li>)}
              </ul>
            </dd>
          </div>
        )}
        {decision.consequence && <Detail term="What follows" text={decision.consequence} />}
      </dl>

      {decision.quote && (
        <blockquote className="mt-4 border-l-2 border-[var(--geist-gray-alpha-300)] pl-3 text-sm italic leading-6 text-[var(--geist-gray-800)]">
          “{decision.quote}”
        </blockquote>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-[var(--geist-red-700)]">{error}</p>}

      {onUpdate && <div className="mt-4 flex flex-wrap items-center gap-2">
        {isDraft ? (
          <>
            <Button variant="primary" disabled={busy} onClick={() => run({ status: "approved" })}>Approve</Button>
            <Button disabled={busy} onClick={() => setEditing(true)}>Edit</Button>
            <Button variant="quiet" disabled={busy} onClick={() => run({ status: "rejected" })}>Reject</Button>
          </>
        ) : (
          <>
            <Button disabled={busy} onClick={() => setEditing(true)}>Edit</Button>
            {(candidates.length > 0 || replacement) && (
              <select
                aria-label={`Replacement for ${decision.title}`}
                value={decision.replaced_by ?? ""}
                disabled={busy}
                onChange={(e) => run({ replacedBy: e.target.value || null })}
                className="h-9 max-w-64 rounded-[var(--geist-radius-sm)] border border-[var(--geist-gray-alpha-300)] bg-[var(--geist-background-200)] px-2 text-sm"
              >
                <option value="">Still in effect</option>
                {candidates.map((c) => <option key={c.id} value={c.id}>Replaced by: {c.title}</option>)}
              </select>
            )}
          </>
        )}
      </div>}
    </article>
  )
}

function Detail({ term, text, muted }: { term: string; text: string; muted?: boolean }) {
  return (
    <div>
      <dt className="font-medium text-[var(--geist-gray-800)]">{term}</dt>
      <dd className={`whitespace-pre-wrap ${muted ? "text-[var(--geist-gray-700)]" : ""}`}>{text}</dd>
    </div>
  )
}
