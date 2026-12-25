"use client"

import type { AccessToken } from "@/lib/db/tokens"
import { useEffect, useState } from "react"
import { api, errorText } from "./api"
import { Button, Input, panel } from "./ui"

const date = (value: string) => new Date(value).toLocaleDateString(undefined, { dateStyle: "medium" })

export default function ConnectTools() {
  const [tokens, setTokens] = useState<AccessToken[] | null>(null)
  const [name, setName] = useState("")
  const [created, setCreated] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    setTokens((await api<{ tokens: AccessToken[] }>("/api/tokens")).tokens)
  }

  useEffect(() => {
    load().catch((err) => setError(errorText(err)))
  }, [])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      await load()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-6 grid gap-5">
      <section className={`${panel} grid gap-4 p-5`}>
        <div>
          <h2 className="text-lg font-semibold">Access tokens</h2>
          <p className="mt-1 text-sm leading-6 text-[var(--geist-gray-800)]">
            A token lets a tool send chats and read your decisions. Treat it like a password.
          </p>
        </div>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void run(async () => {
              const { token } = await api<{ token: string }>("/api/tokens", "POST", { name: name.trim() })
              setCreated(token)
              setCopied(false)
              setName("")
            })
          }}
        >
          <Input className="max-w-64" aria-label="Token name" placeholder="Name, such as My laptop" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
          <Button type="submit" variant="primary" disabled={busy || !name.trim()}>Create token</Button>
        </form>
        {created && (
          <div role="status" className="grid gap-2 rounded-[var(--geist-radius-sm)] border border-[var(--geist-blue-700)] p-3">
            <p className="text-sm font-medium">Copy this token now. It will not be shown again.</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="min-w-0 break-all text-sm">{created}</code>
              <Button
                onClick={() => navigator.clipboard.writeText(created).then(() => setCopied(true), () => setError("Copying failed. Select the token and copy it by hand."))}
              >
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-[var(--geist-red-700)]">{error}</p>}
        {!!tokens?.length && (
          <ul className="divide-y divide-[var(--geist-gray-alpha-200)]">
            {tokens.map((token) => (
              <li key={token.id} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{token.name}</p>
                  <p className="text-xs text-[var(--geist-gray-800)]">
                    Created {date(token.created_at)} · {token.last_used_at ? `Last used ${date(token.last_used_at)}` : "Never used"}
                  </p>
                </div>
                <Button
                  variant="quiet"
                  disabled={busy}
                  aria-label={`Revoke ${token.name}`}
                  onClick={() => {
                    if (window.confirm(`Revoke “${token.name}”? Tools that use it will stop working.`)) {
                      void run(() => api(`/api/tokens/${token.id}`, "DELETE"))
                    }
                  }}
                >
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`${panel} grid gap-3 p-5`}>
        <h2 className="text-lg font-semibold">Send chats from your terminal</h2>
        <Code>{"pip install pylens-ai\npylens login\npylens push"}</Code>
        <p className="text-sm leading-6 text-[var(--geist-gray-800)]">
          Run <code>pylens push</code> in a project folder to choose one of its Claude Code chats. Secrets are removed on
          your computer, and nothing is sent until you confirm.
        </p>
      </section>

      <section className={`${panel} grid gap-3 p-5`}>
        <h2 className="text-lg font-semibold">Let AI tools use your decisions</h2>
        <p className="text-sm leading-6 text-[var(--geist-gray-800)]">
          Connected tools can search approved decisions and propose new ones for you to review. Replace YOUR_TOKEN with a
          token from above.
        </p>
        <h3 className="text-sm font-medium">Claude Code</h3>
        <Code>{'claude mcp add --transport http --scope user pylens https://www.pylens.org/api/mcp --header "Authorization: Bearer YOUR_TOKEN"'}</Code>
        <h3 className="text-sm font-medium">Codex, in ~/.codex/config.toml</h3>
        <Code>{'[mcp_servers.pylens]\nurl = "https://www.pylens.org/api/mcp"\nbearer_token_env_var = "PYLENS_TOKEN"'}</Code>
        <h3 className="text-sm font-medium">Cursor, in ~/.cursor/mcp.json</h3>
        <Code>{`{
  "mcpServers": {
    "pylens": {
      "url": "https://www.pylens.org/api/mcp",
      "headers": { "Authorization": "Bearer YOUR_TOKEN" }
    }
  }
}`}</Code>
      </section>
    </div>
  )
}

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-[var(--geist-radius-sm)] border border-[var(--geist-gray-alpha-200)] bg-[var(--geist-background-100)] p-3 text-sm leading-6">
      {children}
    </pre>
  )
}
