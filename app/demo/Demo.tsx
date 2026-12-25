"use client"

import DecisionCard from "@/app/components/decisions/DecisionCard"
import { Input } from "@/app/components/decisions/ui"
import { DEMO_DECISIONS, DEMO_SOURCE } from "@/lib/decisions/demo"
import { searchDecisions } from "@/lib/decisions/search"
import { useState } from "react"

export default function Demo() {
  const [question, setQuestion] = useState("")
  const shown = question.trim() ? searchDecisions(DEMO_DECISIONS, question) : DEMO_DECISIONS
  return (
    <div className="grid gap-4">
      <Input
        type="search"
        aria-label="Search decisions"
        placeholder="Try: why don't we store chats?"
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
      />
      {!shown.length && <p className="text-sm text-[var(--geist-gray-800)]">No decisions match “{question}”.</p>}
      {shown.map((decision) => (
        <DecisionCard
          key={decision.id}
          decision={decision}
          sourceTitle={DEMO_SOURCE}
          replacement={DEMO_DECISIONS.find((d) => d.id === decision.replaced_by)}
        />
      ))}
    </div>
  )
}
