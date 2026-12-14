import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import pkg from "../../../package.json";
import type { ActivityRepository } from "../activity/activity.repository";
import type { Agent } from "../agents/agents.repository";
import type { SkillsCatalog } from "../skills/skills.catalog";

const STARTED_AT = Date.now();

interface McpDeps {
  agent: Agent;
  activity: ActivityRepository;
  skills: SkillsCatalog;
}

const text = (value: string, isError = false): CallToolResult => ({ content: [{ type: "text", text: value }], isError });

export function createMcpServer({ agent, activity, skills }: McpDeps): McpServer {
  const server = new McpServer({ name: "configit", version: pkg.version });

  /** Embrulha a ferramenta para gravar a chamada no log de atividade. `targetOf` diz o alvo (ex.: a skill lida). */
  const tracked =
    <A>(tool: string, handler: (args: A) => Promise<CallToolResult> | CallToolResult, targetOf?: (args: A) => string) =>
    async (args: A): Promise<CallToolResult> => {
      const start = performance.now();
      let ok = false;
      try {
        const result = await handler(args);
        ok = !result.isError;
        return result;
      } finally {
        activity.record({ agentId: agent.id, tool, target: targetOf?.(args) ?? null, ok, durationMs: performance.now() - start });
      }
    };

  server.registerTool(
    "configit_status",
    {
      title: "Status do ConfigIT",
      description: "Mostra a versão do servidor ConfigIT, há quanto tempo está no ar e qual agente está conectado.",
    },
    tracked("configit_status", () =>
      text(
        JSON.stringify({
          server: "configit",
          version: pkg.version,
          uptimeSeconds: Math.round((Date.now() - STARTED_AT) / 1000),
          agent: agent.name,
        }),
      ),
    ),
  );

  server.registerTool(
    "skills_listar",
    {
      title: "Listar skills",
      description:
        "Lista as skills instaladas na máquina (pastas com SKILL.md dos agentes), com nome, descrição e pasta de origem. Use skill_ler para abrir uma.",
    },
    tracked("skills_listar", () =>
      text(JSON.stringify(skills.list().map(({ name, description, source }) => ({ name, description, source })))),
    ),
  );

  server.registerTool(
    "skill_ler",
    {
      title: "Ler skill",
      description:
        "Devolve as instruções (SKILL.md) de uma skill pelo nome, o caminho da pasta e a lista de arquivos de apoio, que podem ser lidos pelo caminho.",
      inputSchema: { name: z.string().min(1).max(200).describe("Nome da skill, como aparece em skills_listar") },
    },
    tracked(
      "skill_ler",
      ({ name }: { name: string }) => {
        const found = skills.read(name);
        if (!found) return text(`Skill "${name}" não encontrada. Use skills_listar para ver os nomes.`, true);
        const files = found.files.filter((f) => f !== "SKILL.md");
        return text(
          `Pasta: ${found.skill.path}\n` +
            (files.length ? `Arquivos de apoio: ${files.join(", ")}\n` : "") +
            `\n${found.content}`,
        );
      },
      ({ name }) => name,
    ),
  );

  return server;
}
