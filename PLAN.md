# Pylens plan

Pylens turns AI coding chats into a decision log: what was decided, why, what was
rejected, and where it was said. Months later, you or an AI agent can ask "why did
we do it this way?" and get an answer with its source.

## Who it is for

1. Its author, on real projects, every day.
2. A portfolio piece that can be explained and measured.
3. Use at work, within the employer's policy on AI tools and chat data.

Not a goal for now: teams, billing, Slack, or support for every AI tool.

## How it works

```
AI tool chat ──> pylens-ai (pip) or paste on the site
                   │  keep only what was said, remove secrets
                   v
                pylens.org ──> AI drafts decisions ──> you approve ──> timeline and search
                                                                          │
                                AI tools <── MCP server on pylens.org <───┘
```

| Part | Job |
|---|---|
| pylens.org (this Next.js app) | Sign-in, projects, drafting, review, timeline, search |
| `pylens-ai` (Python, in `python/`) | Find chats, remove secrets, send them |
| MCP server (`/api/mcp`) | Let AI tools search decisions and propose new ones |

## Rules

- **Nothing enters the log without approval.** AI only writes drafts.
- **Every AI-drafted decision has a quote from the chat.** The server checks that the
  quote really appears in the text and drops the draft if it does not. Decisions proposed
  over MCP have no chat to check, so they are labelled and always wait for review.
- **Secrets are removed before upload**, and again on the server. Redaction is pattern
  based, so it reduces risk but cannot promise to catch everything.
- **Transcripts are not stored.** Only decisions, their quotes and the chat's title are.
  Tool output, file contents and hidden reasoning are never sent.
- **History is kept.** A decision that changes is marked as replaced, not deleted.
- Every record belongs to one user, and every query checks that.

## Steps

### 1. Website: chat in, decisions out
- [x] Tables for chats (metadata only) and decisions
- [x] Read Claude Code `.jsonl` files and pasted text, in the browser
- [x] Remove secrets in the browser and on the server
- [x] Draft decisions with AI, in chunks, resumable after a failure
- [x] Review screen: approve, edit, reject
- [x] Timeline with search, and decisions added by hand
- [x] Mark a decision as replaced by a newer one
- [x] Tests, and a GitHub workflow that runs them on every PR

Done when: 5 real chats are imported and their decisions are worth keeping.

### 2. `pylens-ai` 0.2.0
- [x] Personal access tokens: create and revoke on the site, stored hashed
- [x] `pylens login`, `pylens push`, `pylens push --dry-run` to see what would be sent
- [x] Claude Code chats first
- [x] Same redaction rules as the site, checked against shared test cases
- [ ] Publish to PyPI: add the trusted publisher on pypi.org once, then push a tag `python-v0.2.0`

Done when: `pip install pylens-ai && pylens push` works on a clean machine.

### 3. MCP server
- [x] `search_decisions` and `propose_decision` (creates a draft)
- [x] Setup instructions for Claude Code, Codex and Cursor

Done when: Claude Code answers a "why" question from an old chat.

### 4. Measure it
- [ ] Label the real decisions in about 20 chats by hand
- [ ] Script that reports precision (how many drafts are real) and recall (how many
      real decisions were found), per model
- [ ] Improve the prompt against those numbers and publish them

Done when: the README states measured results, including the weak spots.

### 5. Present it
- [x] Public demo with Pylens's own decisions, new landing page, README
- [ ] Short video
- [ ] Remove the old tickets and board code

### 6. Use it at work
- [ ] Check the employer's policy first
- [ ] Add the tool the team uses, such as Codex or Cursor
- [ ] Ask "why" in plain language, answered only from approved decisions

## Known risks

| Risk | Response |
|---|---|
| AI invents a reason | Quote check, human approval, measured precision |
| A secret slips through | Redact twice, never store transcripts, `--dry-run` |
| Chat file formats change | One small reader per tool, with tests; report what cannot be read |
| Similar tools exist (Nauro, Entire, cogit) | Fine for the goals above; say so openly and publish measurements |

## Decisions so far

| Decision | Why | Rejected |
|---|---|---|
| Decision log instead of a ticket generator | It is the problem the author has | Specs, tickets and board |
| Hosted on pylens.org | One place for every tool and machine | Local-only files |
| A pip package sends chats | Finds chats by itself; secrets removed before upload | Uploading by hand only |
| Do not store transcripts | They hold private code and personal details | Keeping full chats for context |
| Ownership uses the Google account id | Auth.js makes a new random id at each sign-in | The Auth.js user id |
