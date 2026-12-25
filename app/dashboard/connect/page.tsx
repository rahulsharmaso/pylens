import { auth } from "@/auth"
import ConnectTools from "@/app/components/decisions/ConnectTools"
import Link from "next/link"
import { redirect } from "next/navigation"

export default async function ConnectPage() {
  const session = await auth()
  if (!session) redirect("/sign-in")
  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl px-4 py-8 sm:px-6">
      <Link href="/dashboard" className="text-sm text-[var(--geist-gray-900)] hover:text-[var(--geist-primary)]">
        Back to decisions
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Connect tools</h1>
      <ConnectTools />
    </main>
  )
}
