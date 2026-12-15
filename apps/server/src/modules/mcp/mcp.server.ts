import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import pkg from "../../../package.json";
import type { ActivityRepository } from "../activity/activity.repository";
import type { Agent } from "../agents/agents.repository";
import type { MemoriesRepository } from "../memories/memories.repository";
import { memoryInput } from "../memories/memories.schema";
import type { SkillsCatalog } from "../skills/skills.catalog";

const STARTED_AT = Date.now();

interface McpDeps {
  agent: Agent;
  activity: ActivityRepository;
  skills: SkillsCatalog;
  memories: MemoriesRepository;
}

const SNIPPET = 160;

const text = (value: string, isError = false): CallToolResult => ({ content: [{ type: "text", text: value }], isError });

export function createMcpServer({ agent, activity, skills, memories }: McpDeps): McpServer {
  const server = new McpServer({ name: "configit", version: pkg.version });

  /** Embrulha a ferramenta para gravar a chamada no log de atividade. `targetOf` diz o alvo (ex.: a skill lida). */
  const tracked =
    <A>(tool: string, handler: (args: A) => Promise<CallToolResult> | CallToolResult, targetOf?: (args: A) => string | null) =>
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

  server.registerTool(
    "memoria_buscar",
    {
      title: "Buscar na memória",
      description:
        "Busca nas notas compartilhadas entre os agentes desta máquina (preferências, regras, decisões, contexto de projetos). Sem consulta, lista as mais recentes. Use memoria_ler para o texto completo.",
      inputSchema: {
        query: z.string().max(200).optional().describe("Texto a procurar no título e no corpo"),
        tag: z.string().max(40).optional().describe("Só notas com esta etiqueta"),
        limit: z.number().int().min(1).max(50).optional().describe("Máximo de notas (padrão 20)"),
      },
    },
    tracked("memoria_buscar", ({ query, tag, limit }: { query?: string; tag?: string; limit?: number }) =>
      text(
        JSON.stringify(
          memories.search({ query, tag: tag?.toLowerCase(), limit: limit ?? 20 }).map((m) => ({
            id: m.id,
            title: m.title,
            tags: m.tags,
            pinned: m.pinned,
            updatedAt: new Date(m.updatedAt).toISOString(),
            updatedBy: m.updatedBy ?? "usuário",
            snippet: m.body.length > SNIPPET ? `${m.body.slice(0, SNIPPET)}...` : m.body,
          })),
        ),
      ),
    ),
  );

  server.registerTool(
    "memoria_ler",
    {
      title: "Ler nota da memória",
      description: "Devolve uma nota da memória compartilhada pelo id, com título, etiquetas e texto completo.",
      inputSchema: { id: z.string().min(1).max(64).describe("Id da nota, como aparece em memoria_buscar") },
    },
    tracked(
      "memoria_ler",
      ({ id }: { id: string }) => {
        const m = memories.get(id);
        if (!m) return text(`Nota "${id}" não encontrada. Use memoria_buscar para ver os ids.`, true);
        return text(
          JSON.stringify({
            id: m.id,
            title: m.title,
            tags: m.tags,
            createdBy: m.createdBy ?? "usuário",
            updatedBy: m.updatedBy ?? "usuário",
            updatedAt: new Date(m.updatedAt).toISOString(),
            body: m.body,
          }),
        );
      },
      ({ id }) => id,
    ),
  );

  server.registerTool(
    "memoria_salvar",
    {
      title: "Salvar nota na memória",
      description:
        "Cria uma nota na memória compartilhada, ou atualiza uma existente quando recebe o id. Guarde o que vale para outros agentes e conversas futuras: preferências do usuário, regras, decisões e contexto. Antes de criar, busque para não duplicar.",
      inputSchema: {
        id: z.string().min(1).max(64).optional().describe("Id da nota a atualizar; sem id, cria uma nova"),
        ...memoryInput,
        tags: memoryInput.tags.optional().describe("Etiquetas curtas em minúsculas, ex.: regras, projeto"),
      },
    },
    tracked(
      "memoria_salvar",
      ({ id, title, body, tags }: { id?: string; title: string; body: string; tags?: string[] }) => {
        if (id) {
          const updated = memories.update(id, { title, body, ...(tags ? { tags } : {}) }, agent.id);
          return updated ? text(JSON.stringify({ id: updated.id, saved: "updated" })) : text(`Nota "${id}" não encontrada.`, true);
        }
        const created = memories.create({ title, body, tags: tags ?? [], pinned: false }, agent.id);
        return text(JSON.stringify({ id: created.id, saved: "created" }));
      },
      ({ id }) => id ?? null,
    ),
  );

  server.registerTool(
    "memoria_apagar",
    {
      title: "Apagar nota da memória",
      description: "Apaga uma nota da memória compartilhada pelo id. Use só quando o usuário pedir ou a nota estiver errada.",
      inputSchema: { id: z.string().min(1).max(64).describe("Id da nota") },
    },
    tracked(
      "memoria_apagar",
      ({ id }: { id: string }) => (memories.remove(id) ? text(JSON.stringify({ id, deleted: true })) : text(`Nota "${id}" não encontrada.`, true)),
      ({ id }) => id,
    ),
  );

  return server;
}
