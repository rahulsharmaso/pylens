import type { Decision } from "./types"

// Pylens's own decisions, written by hand from the chat in which it was planned and built.
const make = (
  id: string,
  title: string,
  decision: string,
  reason: string,
  rejected_options: string[] = [],
  extra: Partial<Decision> = {}
): Decision => ({
  id, project_id: "demo", source_id: "demo", title, decision, reason, rejected_options,
  consequence: null, quote: null, status: "approved", replaced_by: null, decided_at: "2026-12-25T12:00:00Z", ...extra,
})

export const DEMO_SOURCE = "Planning and building Pylens"

export const DEMO_DECISIONS: Decision[] = [
  make("mcp", "Tools connect with access tokens", "The MCP server and the pylens command use tokens that the user creates and can revoke.", "It works with Claude Code, Codex and Cursor, and a leaked token can be switched off by itself.", [], { consequence: "A token can send chats and search decisions, but it cannot delete anything or create more tokens." }),
  make("quote", "Drop any draft without a real quote", "The server checks that each quote appears in the chat, and discards the draft if it does not.", "AI can invent a believable reason, and a wrong reason is worse than none.", ["Trusting the AI's summary"]),
  make("store", "Do not store chats", "Only decisions, their quotes and the chat's title are kept.", "Chats often contain private code, keys and personal details.", ["Keeping full chats for context"]),
  make("hosted", "Keep everything on the website", "Decisions live on pylens.org. A small command sends the chats.", "The website already exists, and every tool can use the same log.", ["Files on one computer only"]),
  make("log", "Build a decision log", "Pylens records the decisions made in AI chats and the reasons for them.", "As a project grows, you need to know why it was built that way.", ["A tickets and specs generator"]),
  make("tickets", "Build a specs and tickets generator", "Turn a product idea into specs, tickets and a board.", "", [], { replaced_by: "log", decided_at: "2026-06-29T12:00:00Z" }),
  make("owner", "Identify users by their Google account ID", "Projects and decisions belong to the Google account ID.", "Auth.js creates a new random user ID at every sign-in, so people would lose their data.", ["The Auth.js user ID"], { consequence: "Projects created before this have no owner and stay hidden until one is set." }),
]
