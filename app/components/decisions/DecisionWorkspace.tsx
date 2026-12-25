"use client"

import type { FactoryProject } from "@/lib/factory/types"
import type { Decision, DecisionSource } from "@/lib/decisions/types"
import Link from "next/link"
import { useCallback, useEffect, useMemo, useState } from "react"
import { api, errorText } from "./api"
import DecisionCard from "./DecisionCard"
import DecisionForm from "./DecisionForm"
import ImportPanel from "./ImportPanel"
import { Button, Input, panel } from "./ui"

type Tab = "timeline" | "review" | "import"
type Data = { projectId: string; decisions: Decision[]; sources: DecisionSource[] }
const STORAGE_KEY = "pylens_project"

export default function DecisionWorkspace({ signOut }: { signOut: () => Promise<void> }) {
  const [projects, setProjects] = useState<FactoryProject[] | null>(null)
  const [projectId, setProjectId] = useState<string | null>(null)
  const [data, setData] = useState<Data | null>(null)
  const [tab, setTab] = useState<Tab>("timeline")
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const project = projects?.find((p) => p.id === projectId) ?? null

  useEffect(() => {
    api<{ projects: FactoryProject[] }>("/api/factory/projects")
      .then(({ projects }) => {
        setProjects(projects)
        const last = localStorage.getItem(STORAGE_KEY)
        setProjectId(projects.find((p) => p.id === last)?.id ?? projects[0]?.id ?? null)
      })
      .catch((err) => setError(errorText(err)))
  }, [])

  const load = useCallback(async (id: string) => {
    const result = await api<Omit<Data, "projectId">>(`/api/decisions?projectId=${id}`)
    setData({ projectId: id, ...result })
  }, [])

  useEffect(() => {
    if (!projectId) return
    localStorage.setItem(STORAGE_KEY, projectId)
    load(projectId).catch((err) => setError(errorText(err)))
  }, [projectId, load])

  function selectProject(id: string) {
    setProjectId(id)
    setTab("timeline")
    setError(null)
    setNotice(null)
  }

  async function createProject(name: string) {
    const created = await api<FactoryProject>("/api/factory/projects", "POST", { name })
    setProjects((items) => [created, ...(items ?? [])])
    selectProject(created.id)
  }

  async function deleteProject(target: FactoryProject) {
    if (!window.confirm(`Delete “${target.name}” and all its decisions? This cannot be undone.`)) return
    try {
      await api(`/api/factory/projects/${target.id}`, "DELETE")
      const rest = (projects ?? []).filter((p) => p.id !== target.id)
      setProjects(rest)
      setProjectId(rest[0]?.id ?? null)
    } catch (err) {
      setError(errorText(err))
    }
  }

  // Ignore results that belong to a project the user has already left.
  const current = data && data.projectId === projectId ? data : null
  const drafts = current?.decisions.filter((d) => d.status === "draft") ?? []

  return (
    <div className="min-h-screen bg-[var(--geist-background-100)] text-[var(--geist-primary)]">
      <header className="flex min-h-14 flex-wrap items-center gap-3 border-b border-[var(--geist-gray-alpha-200)] px-4 py-2 sm:px-6">
        <span className="text-lg font-semibold tracking-tight">Pylens</span>
        {!!projects?.length && (
          <select
            aria-label="Project"
            value={projectId ?? ""}
            onChange={(e) => selectProject(e.target.value)}
            className="h-9 min-w-0 max-w-60 rounded-[var(--geist-radius-sm)] border border-[var(--geist-gray-alpha-300)] bg-[var(--geist-background-200)] px-2 text-sm"
          >
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        {!!projects?.length && <NewProject onCreate={createProject} compact />}
        <Link href="/dashboard/connect" className="ml-auto rounded-[var(--geist-radius-sm)] px-3 py-2 text-sm font-medium text-[var(--geist-gray-900)] hover:bg-[var(--geist-gray-alpha-100)] hover:text-[var(--geist-primary)]">
          Connect tools
        </Link>
        <form action={signOut}>
          <Button type="submit" variant="quiet">Sign out</Button>
        </form>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        {error && (
          <p role="alert" className="mb-4 rounded-[var(--geist-radius-sm)] border border-[var(--geist-red-700)] bg-[var(--geist-red-100)] px-3 py-2 text-sm text-[var(--geist-red-700)]">
            {error}
          </p>
        )}
        {!projects && !error && <p role="status" className="text-sm text-[var(--geist-gray-800)]">Loading…</p>}

        {projects?.length === 0 && (
          <section className={`${panel} grid gap-4 p-6`}>
            <h1 className="text-2xl font-semibold tracking-tight">Remember why you built it this way</h1>
            <p className="text-sm leading-6 text-[var(--geist-gray-900)]">
              Create a project, then import an AI chat. Pylens drafts the decisions and you approve the ones worth keeping.
            </p>
            <NewProject onCreate={createProject} />
          </section>
        )}

        {project && (
          <>
            <div className="flex items-center justify-between gap-3">
              <h1 className="min-w-0 truncate text-2xl font-semibold tracking-tight">{project.name}</h1>
              <Button variant="quiet" onClick={() => deleteProject(project)}>Delete project</Button>
            </div>
            <nav aria-label="Project" className="mb-6 mt-4 flex gap-1 border-b border-[var(--geist-gray-alpha-200)]">
              {([["timeline", "Decisions"], ["review", `Review${drafts.length ? ` (${drafts.length})` : ""}`], ["import", "Import a chat"]] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-current={tab === id ? "page" : undefined}
                  onClick={() => { setTab(id); setNotice(null) }}
                  className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === id ? "border-[var(--geist-primary)]" : "border-transparent text-[var(--geist-gray-800)] hover:text-[var(--geist-primary)]"}`}
                >
                  {label}
                </button>
              ))}
            </nav>
            {notice && <p role="status" className="mb-4 text-sm">{notice}</p>}

            {/* Kept mounted so that switching tabs does not stop an import. */}
            <div hidden={tab !== "import"}>
              <ImportPanel
                key={project.id}
                projectId={project.id}
                onDone={(saved) => {
                  setNotice(saved ? `Possible decisions found: ${saved}. Approve the ones worth keeping.` : "No decisions were found in this chat.")
                  setTab("review")
                  load(project.id).catch((err) => setError(errorText(err)))
                }}
              />
            </div>
            {tab !== "import" && !current && !error && <p role="status" className="text-sm text-[var(--geist-gray-800)]">Loading…</p>}
            {tab !== "import" && current && (
              <DecisionList
                key={`${project.id}-${tab}`}
                mode={tab}
                data={current}
                reload={() => load(project.id)}
                onImport={() => setTab("import")}
              />
            )}
          </>
        )}
      </main>
    </div>
  )
}

function DecisionList({
  mode,
  data,
  reload,
  onImport,
}: {
  mode: "timeline" | "review"
  data: Data
  reload: () => Promise<void>
  onImport: () => void
}) {
  const [query, setQuery] = useState("")
  const [adding, setAdding] = useState(false)
  const approved = useMemo(() => data.decisions.filter((d) => d.status === "approved"), [data])
  const all = mode === "review" ? data.decisions.filter((d) => d.status === "draft") : approved

  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = all.filter((d) => {
    const text = [d.title, d.decision, d.reason, d.consequence, d.quote, ...d.rejected_options].join(" ").toLowerCase()
    return words.every((word) => text.includes(word))
  })

  return (
    <div className="grid gap-4">
      {mode === "timeline" && (
        <div className="flex gap-2">
          <Input type="search" aria-label="Search decisions" placeholder="Search decisions and reasons" value={query} onChange={(e) => setQuery(e.target.value)} />
          <Button className="h-auto" onClick={() => setAdding(true)} disabled={adding}>Add by hand</Button>
        </div>
      )}
      {adding && (
        <section className={`${panel} p-5`}>
          <DecisionForm
            submitLabel="Add decision"
            onCancel={() => setAdding(false)}
            onSubmit={async (input) => {
              await api("/api/decisions", "POST", { projectId: data.projectId, ...input })
              await reload()
              setAdding(false)
            }}
          />
        </section>
      )}
      {!all.length && !adding && (
        <section className={`${panel} grid justify-items-start gap-3 p-6`}>
          <p className="text-sm">{mode === "review" ? "Nothing to review." : "No decisions yet."}</p>
          <Button variant="primary" onClick={onImport}>Import a chat</Button>
        </section>
      )}
      {!!all.length && !shown.length && <p className="text-sm text-[var(--geist-gray-800)]">No decisions match “{query}”.</p>}
      {shown.map((decision) => (
        <DecisionCard
          key={decision.id}
          decision={decision}
          sourceTitle={data.sources.find((s) => s.id === decision.source_id)?.title}
          replacement={data.decisions.find((d) => d.id === decision.replaced_by)}
          candidates={approved.filter((d) => d.id !== decision.id)}
          onUpdate={async (update) => {
            await api(`/api/decisions/${decision.id}`, "PATCH", update)
            await reload()
          }}
        />
      ))}
    </div>
  )
}

function NewProject({ onCreate, compact }: { onCreate: (name: string) => Promise<void>; compact?: boolean }) {
  const [open, setOpen] = useState(!compact)
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!open) return <Button variant="quiet" onClick={() => setOpen(true)}>New project</Button>

  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        try {
          await onCreate(name.trim())
          setName("")
          if (compact) setOpen(false)
        } catch (err) {
          setError(errorText(err))
        } finally {
          setBusy(false)
        }
      }}
    >
      <Input className="max-w-56" aria-label="Project name" placeholder="Project name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} autoFocus />
      <Button type="submit" variant="primary" disabled={busy || !name.trim()}>Create project</Button>
      {compact && <Button variant="quiet" onClick={() => setOpen(false)}>Cancel</Button>}
      {error && <p role="alert" className="text-sm text-[var(--geist-red-700)]">{error}</p>}
    </form>
  )
}
