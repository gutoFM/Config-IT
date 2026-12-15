import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Hono } from "hono";
import { bearerToken } from "../../shared/crypto";
import { unauthorized } from "../../shared/errors";
import type { ActivityRepository } from "../activity/activity.repository";
import type { AgentsRepository } from "../agents/agents.repository";
import type { ConnectorsService } from "../connectors/connectors.service";
import type { MemoriesRepository } from "../memories/memories.repository";
import type { SkillsCatalog } from "../skills/skills.catalog";
import { createMcpServer } from "./mcp.server";

interface McpRouteDeps {
  agents: AgentsRepository;
  activity: ActivityRepository;
  skills: SkillsCatalog;
  memories: MemoriesRepository;
  connectors: ConnectorsService;
}

export function mcpRoutes({ agents, activity, skills, memories, connectors }: McpRouteDeps) {
  return new Hono().all("/", async (c) => {
    const key = bearerToken(c.req.header("authorization"));
    const agent = key ? agents.authenticate(key) : null;
    if (!agent) throw unauthorized();

    const server = createMcpServer({ agent, activity, skills, memories, connectors });
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    await server.connect(transport);
    return transport.handleRequest(c.req.raw);
  });
}
