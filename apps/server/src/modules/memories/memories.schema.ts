import { z } from "zod";

/** Limites de uma nota: valem para o app e para os agentes. */
export const MEMORY_LIMITS = { title: 200, body: 50_000, tags: 10, tag: 40 } as const;

const tag = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(MEMORY_LIMITS.tag)
  .regex(/^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u, "Etiqueta só com letras, números, espaço, hífen e sublinhado");

export const memoryInput = {
  title: z.string().trim().min(1).max(MEMORY_LIMITS.title),
  body: z.string().max(MEMORY_LIMITS.body),
  tags: z.array(tag).max(MEMORY_LIMITS.tags),
};

export const memorySchema = z.object({ ...memoryInput, tags: memoryInput.tags.default([]), pinned: z.boolean().default(false) });
export const memoryPatchSchema = z.object({ ...memoryInput, pinned: z.boolean() }).partial();
export type MemoryInput = z.infer<typeof memorySchema>;
export type MemoryPatch = z.infer<typeof memoryPatchSchema>;
