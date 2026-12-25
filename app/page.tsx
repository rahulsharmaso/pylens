import { auth, signIn } from "@/auth"
import DecisionCard from "@/app/components/decisions/DecisionCard"
import { DEMO_DECISIONS, DEMO_SOURCE } from "@/lib/decisions/demo"
import Link from "next/link"

const secondary =
  "flex h-10 items-center rounded-[var(--geist-radius-sm)] border border-[var(--geist-gray-alpha-300)] px-4 text-sm font-medium transition-colors hover:bg-[var(--geist-gray-alpha-100)]"
const primary =
  "flex h-10 items-center rounded-[var(--geist-radius-sm)] bg-[var(--geist-primary)] px-4 text-sm font-medium text-[var(--geist-background-100)] transition-opacity hover:opacity-90"

const STEPS = [
  ["Send a chat", "Paste it, or run pylens push for Claude Code. Likely secrets are removed before it leaves your computer."],
  ["Approve what matters", "AI drafts each decision with its reason and a quote from the chat. You decide what goes in the log."],
  ["Ask why, later", "Search the log yourself, or let Claude Code, Codex and Cursor check it before they change something."],
]

export default async function LandingPage() {
  const session = await auth()

  async function handleSignIn() {
    "use server"
    await signIn("google", { redirectTo: "/dashboard" })
  }

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-4 sm:px-6">
        <span className="text-lg font-semibold tracking-tight">Pylens</span>
        <Link href={session ? "/dashboard" : "/sign-in"} className="text-sm font-medium text-[var(--geist-gray-900)] hover:text-[var(--geist-primary)]">
          {session ? "Dashboard" : "Sign in"}
        </Link>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 sm:px-6">
        <section className="grid items-center gap-10 py-12 lg:grid-cols-2 lg:py-20">
          <div>
            <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
              Your AI chats hold the reasons. Keep them.
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-[var(--geist-gray-900)]">
              Pylens reads the chats where you plan and build, and keeps a log of what you decided, why, and what you turned down.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              {session ? (
                <Link href="/dashboard" className={primary}>Open dashboard</Link>
              ) : (
                <form action={handleSignIn}>
                  <button type="submit" className={primary}>Start with Google</button>
                </form>
              )}
              <Link href="/demo" className={secondary}>See a real log</Link>
            </div>
          </div>
          <DecisionCard decision={DEMO_DECISIONS.find((d) => d.id === "store")!} sourceTitle={DEMO_SOURCE} />
        </section>

        <section className="border-t border-[var(--geist-gray-alpha-200)] py-12">
          <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
          <ol className="mt-6 grid gap-8 md:grid-cols-3">
            {STEPS.map(([title, text]) => (
              <li key={title}>
                <h3 className="text-base font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[var(--geist-gray-900)]">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-t border-[var(--geist-gray-alpha-200)] py-12">
          <h2 className="text-2xl font-semibold tracking-tight">What happens to your chats</h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--geist-gray-900)]">
            You see exactly what will be sent first. The text goes to an AI provider to find decisions. Pylens keeps the
            decisions and their quotes, not the chat. Automatic secret removal can miss things, so check sensitive chats.
          </p>
        </section>
      </main>

      <footer className="border-t border-[var(--geist-gray-alpha-200)] py-6 text-center text-sm text-[var(--geist-gray-800)]">
        <a href="https://github.com/rahulsharmaso/pylens" className="hover:text-[var(--geist-primary)]">Source on GitHub</a>
      </footer>
    </div>
  )
}
