import { idSchema, parse, parseBody, withUser } from "@/lib/api"
import { updateTicketStatus } from "@/lib/db/factory"
import { z } from "zod"

type Params = { ticketId: string }

const statusSchema = z.object({
  status: z.enum(["Backlog", "Ready", "In Progress", "Review", "Done"]),
})

export const PATCH = withUser<Params>(async (req, userId, { ticketId }) => {
  const { status } = await parseBody(req, statusSchema)
  return Response.json(await updateTicketStatus(userId, parse(idSchema, ticketId), status))
}, "write")
