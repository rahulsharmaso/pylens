import { ApiError, idSchema, parse, withUser } from "@/lib/api"
import { deleteToken } from "@/lib/db/tokens"

type Params = { tokenId: string }

export const DELETE = withUser<Params>(async (_req, userId, { tokenId }) => {
  if (!(await deleteToken(userId, parse(idSchema, tokenId)))) throw new ApiError(404, "Token not found")
  return new Response(null, { status: 204 })
}, "write")
