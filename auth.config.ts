import type { NextAuthConfig } from "next-auth"

export const authConfig = {
  pages: {
    signIn: "/sign-in",
  },
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const { nextUrl } = request
      const isLoggedIn = !!auth?.user?.id
      const isOnApi = nextUrl.pathname.startsWith("/api/")
      const isOnDashboard = nextUrl.pathname.startsWith("/dashboard")
      const isOnSignIn = nextUrl.pathname === "/sign-in"

      // First layer only: every API route also checks the session or token itself.
      const hasToken = request.headers.get("authorization")?.startsWith("Bearer pylens_")
      if (isOnApi && !isLoggedIn && !hasToken) {
        return Response.json({ error: "Unauthorized" }, { status: 401 })
      }
      if (isOnDashboard && !isLoggedIn) {
        return Response.redirect(new URL("/sign-in", nextUrl))
      }
      if (isOnSignIn && isLoggedIn) {
        return Response.redirect(new URL("/dashboard", nextUrl))
      }
      return true
    },
    jwt({ token, account }) {
      // Without a database adapter, Auth.js assigns a new random user id on every
      // sign-in. The provider account id is stable, so data ownership uses that.
      if (account) token.uid = `${account.provider}:${account.providerAccountId}`
      // Sessions issued before `uid` existed are invalidated: users sign in again.
      return token.uid ? token : null
    },
    session({ session, token }) {
      session.user.id = token.uid as string
      return session
    },
  },
} satisfies NextAuthConfig
