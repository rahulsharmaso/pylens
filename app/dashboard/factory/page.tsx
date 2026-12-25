import { auth } from "@/auth"
import FactoryWorkspace from "@/app/components/FactoryWorkspace"
import { redirect } from "next/navigation"

// The earlier specs and tickets workspace. Not linked; PLAN.md step 5 removes it.
export default async function FactoryPage() {
  const session = await auth()
  if (!session) redirect("/sign-in")
  return <FactoryWorkspace />
}
