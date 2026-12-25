import type { Decision } from "./types"

const COMMON = new Set("a an and are as at be by did do does for from how in is it not of on or our that the this to us use used was we were what when where which who why with you".split(" "))

function words(text: string) {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
}

/** Ranks decisions by how many of the question's words they contain. Titles count more. */
export function searchDecisions(decisions: Decision[], question: string, limit = 8): Decision[] {
  const wanted = [...new Set(words(question))].filter((word) => !COMMON.has(word))
  if (!wanted.length) return decisions.slice(0, limit)
  return decisions
    .map((decision) => {
      const title = words(decision.title)
      const body = words([decision.decision, decision.reason, decision.consequence, decision.quote, ...decision.rejected_options].join(" "))
      const score = wanted.reduce((sum, word) => {
        // Matching the start of a word covers simple endings, such as "token" and "tokens".
        const has = (list: string[]) => list.some((w) => w === word || (word.length > 3 && w.startsWith(word)) || (w.length > 3 && word.startsWith(w)))
        return sum + (has(title) ? 3 : 0) + (has(body) ? 1 : 0)
      }, 0)
      return { decision, score }
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ decision }) => decision)
}
