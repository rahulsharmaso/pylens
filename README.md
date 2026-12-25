# Pylens

Pylens reads your AI coding chats and keeps a log of what was decided, why, and what was
turned down. Later, you or an AI agent can ask "why did we do it this way?"

[Website](https://www.pylens.org) · [Demo](https://www.pylens.org/demo) · [Plan](PLAN.md)

## How it works

1. **Send a chat.** Paste it on the site, or run `pylens push` for Claude Code.
2. **Review the drafts.** AI drafts decisions with a quote for each one. The server drops any
   draft whose quote is not in the chat. Nothing enters the log until you approve it.
3. **Ask why.** Search on the site, or connect Claude Code, Codex or Cursor over MCP.

## Design choices

- **Chats are not stored.** Only decisions, their quotes and the chat's title are.
- **Secrets are removed twice**, on your computer and on the server, with one shared set of
  rules. This is pattern matching and can miss things.
- **Sending a longer version of a chat continues where it stopped.** Progress and drafts are
  saved in one SQL statement, so retries and double clicks do not create duplicates.
- **Tokens are limited.** They can send chats, search decisions and propose drafts. They
  cannot approve, delete or create tokens. Only their hashes are stored.

## Limits

- The quality of drafted decisions has not been measured yet. That is step 4 of the plan.
- The command finds chats from Claude Code only. Other chats can be pasted or sent as text.
- Similar tools exist, including Nauro, Entire and cogit.

## Run it yourself

You need Node 22, a [Neon](https://neon.tech) Postgres database, a Google OAuth client and a
Mistral API key. Tables are created on first use.

```
npm install
npm run dev
```

Put these in `.env.local`:

| Variable | Value |
|---|---|
| `AUTH_SECRET` | Output of `openssl rand -base64 32` |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | OAuth client with the redirect URI `http://localhost:3000/api/auth/callback/google` |
| `DATABASE_URL` | Neon connection string |
| `MISTRAL_API_KEY` | Mistral API key |

Tests: `npm test`, and `pip install ./python && python -m unittest discover -s python/tests`.

## Layout

| Path | Contents |
|---|---|
| `app/` | Pages and API routes (Next.js) |
| `lib/capture/` | Reading chats and removing secrets |
| `lib/decisions/`, `lib/mcp/` | Drafting, searching, and the MCP server |
| `python/` | The `pylens-ai` command |
