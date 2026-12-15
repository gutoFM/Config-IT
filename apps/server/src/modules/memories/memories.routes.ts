import { Hono } from "hono";
import { z } from "zod";
import { notFound } from "../../shared/errors";
import type { ActivityRepository } from "../activity/activity.repository";
import type { MemoriesRepository } from "./memories.repository";
import { memoryPatchSchema, memorySchema } from "./memories.schema";

const querySchema = z.object({ q: z.string().max(200).optional(), tag: z.string().max(40).optional() });

export function memoriesRoutes(memories: MemoriesRepository, activity: ActivityRepository) {
  return new Hono()
    .get("/", (c) => {
      const { q, tag } = querySchema.parse(c.req.query());
      const reads = new Map(activity.targetReaders("memoria_ler").map((r) => [r.target, r]));
      const list = memories.search({ query: q, tag }).map((m) => ({
        ...m,
        reads: reads.get(m.id)?.calls ?? 0,
        readers: reads.get(m.id)?.agents ?? 0,
      }));
      return c.json({ memories: list, tags: memories.tags() });
    })
    .post("/", async (c) => {
      const input = memorySchema.parse(await c.req.json());
      return c.json({ memory: memories.create(input, null) }, 201);
    })
    .patch("/:id", async (c) => {
      const memory = memories.update(c.req.param("id"), memoryPatchSchema.parse(await c.req.json()), null);
      if (!memory) throw notFound("Nota");
      return c.json({ memory });
    })
    .delete("/:id", (c) => {
      if (!memories.remove(c.req.param("id"))) throw notFound("Nota");
      return c.json({ ok: true });
    });
}
