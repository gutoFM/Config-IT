import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import pkg from "../../../package.json";
import type { ActivityRepository } from "../activity/activity.repository";
import type { Agent } from "../agents/agents.repository";

const STARTED_AT = Date.now();

interface McpDeps {
  agent: Agent;
  activity: ActivityRepository;
}

export function createMcpServer({ agent, activity }: McpDeps): McpServer {
  const server = new McpServer({ name: "configit", version: pkg.version });

  const tracked =
    (tool: string, handler: () => Promise<CallToolResult> | CallToolResult) => async (): Promise<CallToolResult> => {
      const start = performance.now();
      let ok = false;
      try {
        const result = await handler();
        ok = !result.isError;
        return result;
      } finally {
        activity.record({ agentId: agent.id, tool, ok, durationMs: performance.now() - start });
      }
    };

  server.registerTool(
    "configit_status",
    {
      title: "Status do ConfigIT",
      description: "Mostra a versão do servidor ConfigIT, há quanto tempo está no ar e qual agente está conectado.",
    },
    tracked("configit_status", () => ({
      content: [
        {
          type: "text",
          text: JSON.stringify({
            server: "configit",
            version: pkg.version,
            uptimeSeconds: Math.round((Date.now() - STARTED_AT) / 1000),
            agent: agent.name,
          }),
        },
      ],
    })),
  );

  return server;
}
