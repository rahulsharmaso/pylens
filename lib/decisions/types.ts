export type DecisionStatus = "draft" | "approved" | "rejected"

export type Decision = {
  id: string
  project_id: string
  source_id: string | null
  title: string
  decision: string
  reason: string
  rejected_options: string[]
  consequence: string | null
  quote: string | null
  status: DecisionStatus
  replaced_by: string | null
  decided_at: string
}

export type DecisionSource = {
  id: string
  title: string
  tool: string
  turns_done: number
  created_at: string
}
