import { checkDrafts } from "@/lib/decisions/extract"
import { describe, expect, it } from "vitest"

const draft = (quote: string, extra = {}) => ({
  title: "Use Postgres", decision: "Store data in Postgres.", reason: "", rejected_options: [], consequence: null, quote, ...extra,
})
const run = (decisions: unknown[]) => checkDrafts("```json\n" + JSON.stringify({ decisions }) + "\n```", "User: Let's **use Postgres**,\nit’s simpler.")

describe("checkDrafts", () => {
  it("keeps a draft whose quote is in the chat, ignoring formatting", () => {
    expect(run([draft("let's use Postgres, it's simpler")])).toMatchObject({ drafts: [{ title: "Use Postgres" }], dropped: 0 })
  })
  it("drops invented and trivial quotes", () => {
    expect(run([draft("We must use Postgres for compliance"), draft("use")])).toEqual({ drafts: [], dropped: 2 })
  })
  it("drops malformed drafts but keeps the good ones", () => {
    const result = run([{ title: "x" }, "nonsense", draft("use Postgres", { rejected_options: "bad" })])
    expect(result.dropped).toBe(2)
    expect(result.drafts[0].rejected_options).toEqual([])
  })
  it("fails clearly when there is no JSON", () => {
    expect(() => checkDrafts("Sorry", "x")).toThrow("did not return JSON")
  })
})
