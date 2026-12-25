import { ApiError } from "@/lib/api"
import type { Draft } from "@/lib/decisions/extract"
import type { Decision, DecisionSource, DecisionStatus } from "@/lib/decisions/types"
import { ensureFactorySchema, getProject } from "./factory"
import { sql } from "./index"

let schemaReady: Promise<void> | null = null

function ensureSchema() {
  schemaReady ??= createSchema().catch((err) => {
    schemaReady = null
    throw err
  })
  return schemaReady
}

async function createSchema() {
  await ensureFactorySchema() // creates factory_projects, which these tables refer to
  await sql`
    CREATE TABLE IF NOT EXISTS decision_sources (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      project_id UUID NOT NULL REFERENCES factory_projects(id) ON DELETE CASCADE,
      external_id TEXT NOT NULL,
      title TEXT NOT NULL,
      tool TEXT NOT NULL,
      turns_done INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (project_id, external_id)
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS decisions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      project_id UUID NOT NULL REFERENCES factory_projects(id) ON DELETE CASCADE,
      source_id UUID REFERENCES decision_sources(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      decision TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      rejected_options JSONB NOT NULL DEFAULT '[]'::jsonb,
      consequence TEXT,
      quote TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      replaced_by UUID REFERENCES decisions(id) ON DELETE SET NULL,
      decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS decisions_project_idx ON decisions (project_id, decided_at DESC)`
}

/** Checks ownership first: getProject throws a 404 for anyone else's project. */
async function openProject(userId: string, projectId: string) {
  await getProject(userId, projectId)
  await ensureSchema()
}

export async function listDecisions(userId: string, projectId: string) {
  await openProject(userId, projectId)
  const [decisions, sources] = await Promise.all([
    sql`
      SELECT id, project_id, source_id, title, decision, reason, rejected_options, consequence,
             quote, status, replaced_by, decided_at
      FROM decisions WHERE project_id = ${projectId} AND status <> 'rejected'
      ORDER BY decided_at DESC, created_at DESC
    `,
    sql`
      SELECT id, title, tool, turns_done, created_at FROM decision_sources
      WHERE project_id = ${projectId} ORDER BY created_at DESC
    `,
  ])
  return { decisions: decisions as Decision[], sources: sources as DecisionSource[] }
}

type NewDecision = {
  projectId: string
  title: string
  decision: string
  reason: string
  rejectedOptions: string[]
  consequence: string | null
}

/** Added by the user on the site, so it is approved from the start. */
export async function createDecision(userId: string, input: NewDecision): Promise<Decision> {
  await openProject(userId, input.projectId)
  return insertDecision(input, "approved", null)
}

/** Proposed by an AI tool over MCP: always a draft, with no quote to check it against. */
export async function proposeDecision(userId: string, input: NewDecision): Promise<Decision> {
  const source = await openSource(userId, {
    projectId: input.projectId,
    externalId: "mcp",
    title: "Proposed by an AI tool",
    tool: "mcp",
  })
  return insertDecision(input, "draft", source.id)
}

async function insertDecision(input: NewDecision, status: DecisionStatus, sourceId: string | null) {
  const rows = await sql`
    INSERT INTO decisions (project_id, source_id, title, decision, reason, rejected_options, consequence, status)
    VALUES (${input.projectId}, ${sourceId}, ${input.title}, ${input.decision}, ${input.reason},
            ${JSON.stringify(input.rejectedOptions)}::jsonb, ${input.consequence}, ${status})
    RETURNING id, project_id, source_id, title, decision, reason, rejected_options, consequence,
              quote, status, replaced_by, decided_at
  `
  return rows[0] as Decision
}

export async function updateDecision(
  userId: string,
  decisionId: string,
  input: {
    title?: string
    decision?: string
    reason?: string
    rejectedOptions?: string[]
    consequence?: string | null
    status?: DecisionStatus
    replacedBy?: string | null
  }
): Promise<Decision> {
  await ensureSchema()
  const found = await sql`
    SELECT d.* FROM decisions d JOIN factory_projects p ON p.id = d.project_id
    WHERE d.id = ${decisionId} AND p.user_id = ${userId}
  `
  const current = found[0] as Decision | undefined
  if (!current) throw new ApiError(404, "Decision not found")

  if (input.replacedBy) await assertCanReplace(current, input.replacedBy)

  const rows = await sql`
    UPDATE decisions SET
      title = ${input.title ?? current.title},
      decision = ${input.decision ?? current.decision},
      reason = ${input.reason ?? current.reason},
      rejected_options = ${JSON.stringify(input.rejectedOptions ?? current.rejected_options)}::jsonb,
      consequence = ${input.consequence === undefined ? current.consequence : input.consequence},
      status = ${input.status ?? current.status},
      replaced_by = ${input.replacedBy === undefined ? current.replaced_by : input.replacedBy},
      updated_at = NOW()
    WHERE id = ${decisionId}
    RETURNING id, project_id, source_id, title, decision, reason, rejected_options, consequence,
              quote, status, replaced_by, decided_at
  `
  return rows[0] as Decision
}

async function assertCanReplace(current: Decision, replacementId: string) {
  // Follow the chain from the replacement: it must not lead back to this decision.
  const rows = await sql`
    WITH RECURSIVE chain AS (
      SELECT id, replaced_by FROM decisions
      WHERE id = ${replacementId} AND project_id = ${current.project_id} AND status = 'approved'
      UNION
      SELECT d.id, d.replaced_by FROM decisions d JOIN chain c ON d.id = c.replaced_by
    )
    SELECT id FROM chain
  `
  if (!rows.length) throw new ApiError(400, "The replacement must be an approved decision in this project")
  if (rows.some((row) => row.id === current.id)) {
    throw new ApiError(400, "These decisions would replace each other")
  }
}

/** Finds the chat if it was imported before, so the import can continue. */
export async function openSource(
  userId: string,
  input: { projectId: string; externalId: string; title: string; tool: string }
): Promise<DecisionSource> {
  await openProject(userId, input.projectId)
  const rows = await sql`
    INSERT INTO decision_sources (project_id, external_id, title, tool)
    VALUES (${input.projectId}, ${input.externalId}, ${input.title}, ${input.tool})
    ON CONFLICT (project_id, external_id) DO UPDATE SET title = EXCLUDED.title
    RETURNING id, title, tool, turns_done, created_at
  `
  return rows[0] as DecisionSource
}

export async function getSourceForExtract(userId: string, sourceId: string) {
  await ensureSchema()
  const rows = await sql`
    SELECT s.id, s.project_id, s.turns_done FROM decision_sources s
    JOIN factory_projects p ON p.id = s.project_id
    WHERE s.id = ${sourceId} AND p.user_id = ${userId}
  `
  if (!rows[0]) throw new ApiError(404, "Chat not found")
  // Rejected titles are included so the AI does not propose them again.
  const titles = await sql`
    SELECT title FROM decisions WHERE project_id = ${rows[0].project_id}
    ORDER BY created_at DESC LIMIT 100
  `
  return { turnsDone: Number(rows[0].turns_done), titles: titles.map((row) => row.title as string) }
}

/**
 * Saves drafts and progress in one statement. If the same part of a chat is sent twice,
 * only the first request matches `fromTurn`, so drafts are never duplicated.
 */
export async function saveDrafts(
  sourceId: string,
  fromTurn: number,
  throughTurn: number,
  drafts: Draft[],
  decidedAt?: string
): Promise<number> {
  const rows = await sql`
    WITH claimed AS (
      UPDATE decision_sources SET turns_done = ${throughTurn}
      WHERE id = ${sourceId} AND turns_done = ${fromTurn}
      RETURNING id, project_id
    )
    INSERT INTO decisions (project_id, source_id, title, decision, reason, rejected_options, consequence, quote, decided_at)
    SELECT c.project_id, c.id, d.title, d.decision, d.reason, d.rejected_options, d.consequence, d.quote,
           COALESCE(${decidedAt ?? null}::timestamptz, NOW())
    FROM claimed c CROSS JOIN jsonb_to_recordset(${JSON.stringify(drafts)}::jsonb)
      AS d(title TEXT, decision TEXT, reason TEXT, rejected_options JSONB, consequence TEXT, quote TEXT)
    RETURNING id
  `
  return rows.length
}
