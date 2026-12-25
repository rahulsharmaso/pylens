import { searchDecisions } from "@/lib/decisions/search"
import type { Decision } from "@/lib/decisions/types"
import { expect, it } from "vitest"

const make = (title: string, reason = ""): Decision => ({
  id: title, project_id: "p", source_id: null, title, decision: "", reason, rejected_options: [],
  consequence: null, quote: null, status: "approved", replaced_by: null, decided_at: "2026-01-01",
})
const all = [make("Host on Vercel", "Postgres works there"), make("Use Postgres"), make("Hash access tokens")]
const titles = (question: string) => searchDecisions(all, question).map((d) => d.title)

it("ranks title matches first", () => expect(titles("Why did we use Postgres?")).toEqual(["Use Postgres", "Host on Vercel"]))
it("matches simple word endings", () => expect(titles("token")).toEqual(["Hash access tokens"]))
it("returns nothing when nothing matches", () => expect(titles("billing")).toEqual([]))
it("returns the newest when there is no question", () => expect(titles("why is it")).toHaveLength(3))
