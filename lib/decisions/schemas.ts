import { idSchema } from "@/lib/api"
import { MAX_CHUNK_CHARS } from "@/lib/capture/chunk"
import { z } from "zod"

const fields = {
  title: z.string().trim().min(1).max(200),
  decision: z.string().trim().min(1).max(4000),
  reason: z.string().trim().max(4000),
  rejectedOptions: z.array(z.string().trim().min(1).max(1000)).max(20),
  consequence: z.string().trim().max(4000).nullable(),
}

export const createDecisionSchema = z.object({
  projectId: idSchema,
  ...fields,
  rejectedOptions: fields.rejectedOptions.default([]),
  consequence: fields.consequence.default(null),
})

export const updateDecisionSchema = z.object({
  ...z.object(fields).partial().shape,
  status: z.enum(["draft", "approved", "rejected"]).optional(),
  replacedBy: idSchema.nullable().optional(),
})

export const sourceSchema = z.object({
  projectId: idSchema,
  externalId: z.string().min(1).max(200),
  title: z.string().trim().min(1).max(200),
  tool: z.enum(["claude-code", "text"]),
})

export const extractSchema = z
  .object({
    sourceId: idSchema,
    fromTurn: z.int().min(0),
    throughTurn: z.int().min(1),
    text: z.string().min(1).max(MAX_CHUNK_CHARS * 2),
    at: z.iso.datetime({ offset: true }).optional(),
  })
  .refine((v) => v.throughTurn > v.fromTurn, "throughTurn must be after fromTurn")
