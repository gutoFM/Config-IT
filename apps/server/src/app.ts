import type { Database } from "bun:sqlite";
import { Hono } from "hono";
import { cors } from "hono/cors";
import pkg from "../package.json";
import { activityRoutes } from "./modules/activity/activity.routes";
import { createActivityRepository } from "./modules/activity/activity.repository";
import { createAgentsRepository } from "./modules/agents/agents.repository";
import { agentsRoutes } from "./modules/agents/agents.routes";
import { connectorsRoutes, oauthCallbackRoutes } from "./modules/connectors/connectors.routes";
import { createConnectorsRepository } from "./modules/connectors/connectors.repository";
import { createConnectorsService } from "./modules/connectors/connectors.service";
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
  /** Endereço em que o servidor atende, para o retorno do OAuth (ex.: http://127.0.0.1:4319). */
  publicUrl?: string;
  /** Troca o fetch de saída (conectores); usado nos testes. */
  fetch?: typeof fetch;
}

export function createApp({ db, adminToken, skillDirs = [], publicUrl = "http://127.0.0.1:4319", fetch: fetchFn }: AppDeps) {
  const agents = createAgentsRepository(db);
  const activity = createActivityRepository(db);
  const skills = createSkillsCatalog(skillDirs);
  const memories = createMemoriesRepository(db);
  const connectorsRepo = createConnectorsRepository(db);
  const connectors = createConnectorsService({ repo: connectorsRepo, callbackUrl: `${publicUrl}/oauth/callback`, fetch: fetchFn });

  const admin = new Hono()
    .use(async (c, next) => {
      const token = bearerToken(c.req.header("authorization"));
      if (!token || !safeEqual(token, adminToken)) throw unauthorized();
      await next();
    })
    .route("/agents", agentsRoutes(agents))
    .route("/activity", activityRoutes(activity))
    .route("/skills", skillsRoutes(skills, activity))
    .route("/memories", memoriesRoutes(memories, activity))
    .route("/connectors", connectorsRoutes(connectorsRepo, connectors));

  return new Hono()
    .onError(handleError)
    .use(cors({ origin: DESKTOP_ORIGINS, allowHeaders: ["Authorization", "Content-Type"] }))
    .get("/health", (c) => c.json({ ok: true, version: pkg.version }))
    .route("/v1", admin)
    .route("/oauth", oauthCallbackRoutes(connectors))
    .route("/mcp", mcpRoutes({ agents, activity, skills, memories, connectors }));
}
