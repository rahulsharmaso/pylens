import { withUser } from "@/lib/api"
import { createMcpServer } from "@/lib/mcp/server"
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js"

// Stateless: each request gets its own server, which suits serverless hosting.
export const POST = withUser(async (req, userId) => {
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  await createMcpServer(userId).connect(transport)
  return transport.handleRequest(req)
}, "write", { allowToken: true })

// No server-sent stream or sessions to end. MCP clients expect 405 here.
const notAllowed = () => Response.json({ error: "Method not allowed" }, { status: 405, headers: { Allow: "POST" } })
export const GET = notAllowed
export const DELETE = notAllowed
