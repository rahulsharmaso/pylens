import { ApiError } from "@/lib/api"
import { redact } from "@/lib/capture/redact"
import { listDecisions, proposeDecision } from "@/lib/db/decisions"
import { listProjects } from "@/lib/db/factory"
import { searchDecisions } from "@/lib/decisions/search"
import type { Decision } from "@/lib/decisions/types"
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"

const project = z.string().max(120).optional().describe("Pylens project name. Needed only if there is more than one project.")

const INSTRUCTIONS = `Pylens keeps this project's decision log: what was decided, why, and what was turned down.
Search it before you change architecture, tools, data or security, and when someone asks why something is the way it is.
When the user settles a decision that will matter later, propose it. The user approves it on pylens.org.`

export function createMcpServer(userId: string) {
  const server = new McpServer({ name: "pylens", version: "1.0.0" }, { instructions: INSTRUCTIONS })

  server.registerTool(
    "search_decisions",
    {
      title: "Search decisions",
      description: "Find approved project decisions and the reasons for them. Leave the question out to get the newest ones.",
      inputSchema: { question: z.string().max(500).optional().describe("What you want to know"), project },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ question, project }) =>
      reply(async () => {
        const target = await findProject(userId, project)
        const { decisions } = await listDecisions(userId, target.id)
        const approved = decisions.filter((d) => d.status === "approved")
        const found = searchDecisions(approved, question ?? "")
        if (!found.length) return `No approved decisions in “${target.name}” match. Do not guess the reason.`
        return `Decisions in “${target.name}”:\n\n${found.map((d) => describe(d, approved)).join("\n\n")}`
      })
  )

  server.registerTool(
    "propose_decision",
    {
      title: "Propose a decision",
      description: "Save a decision the user has made as a draft for them to approve. Give only reasons that were actually stated.",
      inputSchema: {
        title: z.string().trim().min(1).max(200).describe("Short statement of the choice"),
        decision: z.string().trim().min(1).max(4000).describe("What was decided, in one or two sentences"),
        reason: z.string().trim().max(4000).describe("Why, as stated. Empty if no reason was given"),
        rejected_options: z.array(z.string().trim().min(1).max(1000)).max(20).default([]).describe("Options turned down, and why"),
        consequence: z.string().trim().max(4000).optional().describe("What follows from it"),
        project,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    (input) =>
      reply(async () => {
        const target = await findProject(userId, input.project)
        const clean = (text: string) => redact(text).text
        await proposeDecision(userId, {
          projectId: target.id,
          title: clean(input.title).slice(0, 200),
          decision: clean(input.decision),
          reason: clean(input.reason),
          rejectedOptions: input.rejected_options.map(clean),
          consequence: input.consequence ? clean(input.consequence) : null,
        })
        return `Saved as a draft in “${target.name}”. The user can approve it on https://www.pylens.org/dashboard`
      })
  )

  return server
}

async function findProject(userId: string, name?: string) {
  const projects = await listProjects(userId)
  if (!projects.length) throw new ApiError(400, "There are no projects yet. Create one on https://www.pylens.org/dashboard")
  const matches = name ? projects.filter((p) => p.name.toLowerCase() === name.trim().toLowerCase()) : projects
  if (matches.length === 1) return matches[0]
  const names = projects.map((p) => p.name).join(", ")
  throw new ApiError(400, name ? `No single project is called “${name}”. Projects: ${names}` : `Say which project. Projects: ${names}`)
}

function describe(decision: Decision, all: Decision[]) {
  const replacement = all.find((d) => d.id === decision.replaced_by)
  return [
    `## ${decision.title}`,
    replacement && `NO LONGER IN EFFECT. Replaced by: ${replacement.title}. ${replacement.decision}`,
    `Date: ${new Date(decision.decided_at).toISOString().slice(0, 10)}`,
    `Decision: ${decision.decision}`,
    `Why: ${decision.reason || "No reason was recorded."}`,
    decision.rejected_options.length > 0 && `Turned down: ${decision.rejected_options.join("; ")}`,
    decision.consequence && `What follows: ${decision.consequence}`,
    decision.quote && `Quote: “${decision.quote}”`,
  ].filter(Boolean).join("\n")
}

/** Tool errors go back to the AI as text it can act on. Unexpected ones stay private. */
async function reply(run: () => Promise<string>) {
  try {
    return { content: [{ type: "text" as const, text: await run() }] }
  } catch (err) {
    if (!(err instanceof ApiError)) console.error("MCP tool failed:", err)
    const text = err instanceof ApiError ? err.message : "Pylens could not complete this. Please try again."
    return { content: [{ type: "text" as const, text }], isError: true }
  }
}
