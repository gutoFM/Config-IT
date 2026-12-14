import { Hono } from "hono";
import { z } from "zod";
import { notFound } from "../../shared/errors";
import type { AgentsRepository } from "./agents.repository";

const createSchema = z.object({ name: z.string().trim().min(1).max(60) });

export function agentsRoutes(agents: AgentsRepository) {
  return new Hono()
    .get("/", (c) => c.json({ agents: agents.list() }))
    .post("/", async (c) => {
      const { name } = createSchema.parse(await c.req.json());
      return c.json(agents.create(name), 201);
    })
    .delete("/:id", (c) => {
      const agent = agents.revoke(c.req.param("id"));
      if (!agent) throw notFound("Agente");
      return c.json({ agent });
    });
}
