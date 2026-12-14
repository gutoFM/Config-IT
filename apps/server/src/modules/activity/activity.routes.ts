import { Hono } from "hono";
import { z } from "zod";
import type { ActivityRepository } from "./activity.repository";

const querySchema = z.object({ limit: z.coerce.number().int().min(1).max(500).default(100) });
const summarySchema = z.object({ since: z.coerce.number().int().min(0) });

export function activityRoutes(activity: ActivityRepository) {
  return new Hono()
    .get("/", (c) => {
      const { limit } = querySchema.parse(c.req.query());
      return c.json({ activity: activity.recent(limit) });
    })
    .get("/summary", (c) => {
      const { since } = summarySchema.parse(c.req.query());
      return c.json(activity.summary(since));
    });
}
