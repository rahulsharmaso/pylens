import { auth, signOut } from "@/auth"
import { redirect } from "next/navigation"
import DecisionWorkspace from "../components/decisions/DecisionWorkspace"

export default async function DashboardPage() {
  const session = await auth()
  if (!session) redirect("/sign-in")

  async function handleSignOut() {
    "use server"
    await signOut({ redirectTo: "/" })
  }

  return <DecisionWorkspace signOut={handleSignOut} />
}
