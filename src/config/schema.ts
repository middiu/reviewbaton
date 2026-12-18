import { z } from "zod";
import { CLI_IDS, EFFORTS, GATES } from "../types.js";

export const roleSchema = z
  .object({
    cli: z.enum(CLI_IDS).optional(),
    model: z.string().min(1).optional(),
    effort: z.enum(EFFORTS).optional(),
  })
  .strict();

export const configSchema = z
  .object({
    developer: roleSchema.optional(),
    reviewer: roleSchema.optional(),
    maxIterations: z.number().int().positive().optional(),
    until: z.enum(GATES).optional(),
    handoff: z.string().min(1).optional(),
    timeout: z.string().min(1).optional(),
  })
  .strict();

export type FileConfig = z.infer<typeof configSchema>;
