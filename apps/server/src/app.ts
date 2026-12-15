import type { Database } from "bun:sqlite";
import { Hono } from "hono";
import { cors } from "hono/cors";
import pkg from "../package.json";
import { activityRoutes } from "./modules/activity/activity.routes";
import { createActivityRepository } from "./modules/activity/activity.repository";
import { createAgentsRepository } from "./modules/agents/agents.repository";
import { agentsRoutes } from "./modules/agents/agents.routes";
import { mcpRoutes } from "./modules/mcp/mcp.routes";
import { createMemoriesRepository } from "./modules/memories/memories.repository";
import { memoriesRoutes } from "./modules/memories/memories.routes";
import { createSkillsCatalog } from "./modules/skills/skills.catalog";
import { skillsRoutes } from "./modules/skills/skills.routes";
import { bearerToken, safeEqual } from "./shared/crypto";
import { handleError, unauthorized } from "./shared/errors";

const DESKTOP_ORIGINS = ["tauri://localhost", "http://tauri.localhost", "http://localhost:1420"];

interface AppDeps {
  db: Database;
  adminToken: string;
  skillDirs?: string[];
}

export function createApp({ db, adminToken, skillDirs = [] }: AppDeps) {
  const agents = createAgentsRepository(db);
  const activity = createActivityRepository(db);
  const skills = createSkillsCatalog(skillDirs);
  const memories = createMemoriesRepository(db);

  const admin = new Hono()
    .use(async (c, next) => {
      const token = bearerToken(c.req.header("authorization"));
      if (!token || !safeEqual(token, adminToken)) throw unauthorized();
      await next();
    })
    .route("/agents", agentsRoutes(agents))
    .route("/activity", activityRoutes(activity))
    .route("/skills", skillsRoutes(skills, activity))
    .route("/memories", memoriesRoutes(memories, activity));

  return new Hono()
    .onError(handleError)
    .use(cors({ origin: DESKTOP_ORIGINS, allowHeaders: ["Authorization", "Content-Type"] }))
    .get("/health", (c) => c.json({ ok: true, version: pkg.version }))
    .route("/v1", admin)
    .route("/mcp", mcpRoutes({ agents, activity, skills, memories }));
}
