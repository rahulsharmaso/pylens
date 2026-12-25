import rules from "./redaction-rules.json"

type Rule = { name: string; pattern: string; keepPrefix?: boolean; ignoreCase?: boolean }

// The rules live in JSON so the Python package can use exactly the same ones.
const compiled = (rules as Rule[]).map((rule) => ({
  ...rule,
  regex: new RegExp(rule.pattern, rule.ignoreCase ? "gi" : "g"),
}))

/** Replaces likely secrets and personal details. Pattern based, so not a guarantee. */
export function redact(text: string): { text: string; count: number } {
  let count = 0
  for (const { regex, name, keepPrefix } of compiled) {
    text = text.replace(regex, (match: string, prefix: unknown) => {
      if (!match.includes("[REDACTED:")) count++
      return `${keepPrefix ? prefix : ""}[REDACTED:${name}]`
    })
  }
  return { text, count }
}
