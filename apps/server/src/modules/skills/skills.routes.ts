import { Hono } from "hono";
import type { ActivityRepository } from "../activity/activity.repository";
import type { SkillsCatalog } from "./skills.catalog";

const WEEK_MS = 7 * 24 * 3_600_000;

export function skillsRoutes(catalog: SkillsCatalog, activity: ActivityRepository) {
  return new Hono().get("/", (c) => {
    const usage = new Map(activity.targetUsage("skill_read", Date.now() - WEEK_MS).map((u) => [u.target, u]));
    const skills = catalog.list().map((skill) => ({
      ...skill,
      usesWeek: usage.get(skill.name)?.recent ?? 0,
      lastUsedAt: usage.get(skill.name)?.lastAt ?? null,
    }));
    return c.json({ skills });
  });
}
