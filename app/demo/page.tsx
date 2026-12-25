import type { Metadata } from "next"
import Link from "next/link"
import Demo from "./Demo"

export const metadata: Metadata = {
  title: "Demo · Pylens",
  description: "The decisions behind Pylens, kept in Pylens.",
}

export default function DemoPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl px-4 py-8 sm:px-6">
      <Link href="/" className="text-sm text-[var(--geist-gray-900)] hover:text-[var(--geist-primary)]">Back to Pylens</Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Why Pylens is built the way it is</h1>
      <p className="mb-6 mt-2 text-sm leading-6 text-[var(--geist-gray-900)]">
        These are real decisions from the chat in which Pylens was planned and built. They were written up by hand for this demo.
      </p>
      <Demo />
    </main>
  )
}
