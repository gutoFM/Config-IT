import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { type CallToolResult, CallToolRequestSchema, ListToolsRequestSchema, type Tool } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import pkg from "../../../package.json";
import type { ActivityRepository } from "../activity/activity.repository";
import type { Agent } from "../agents/agents.repository";
import type { ConnectorsService } from "../connectors/connectors.service";
import type { MemoriesRepository } from "../memories/memories.repository";
import { memoryInput } from "../memories/memories.schema";
import type { SkillsCatalog } from "../skills/skills.catalog";

const STARTED_AT = Date.now();
const SNIPPET = 160;

interface McpDeps {
  agent: Agent;
  activity: ActivityRepository;
  skills: SkillsCatalog;
  memories: MemoriesRepository;
  connectors: ConnectorsService;
}

/** Ferramenta própria do ConfigIT: esquema em zod (validado na chamada) e o alvo que vai para o log. */
interface LocalTool<S extends z.ZodObject = z.ZodObject> {
  name: string;
  title: string;
  description: string;
  input: S;
  run: (args: z.infer<S>) => CallToolResult | Promise<CallToolResult>;
  target?: (args: z.infer<S>) => string | null;
}

const define = <S extends z.ZodObject>(tool: LocalTool<S>): LocalTool => tool as unknown as LocalTool;

const text = (value: string, isError = false): CallToolResult => ({ content: [{ type: "text", text: value }], isError });

function localTools({ agent, skills, memories }: McpDeps): LocalTool[] {
  return [
    define({
      name: "configit_status",
      title: "Status do ConfigIT",
      description: "Mostra a versão do servidor ConfigIT, há quanto tempo está no ar e qual agente está conectado.",
      input: z.object({}),
      run: () =>
        text(JSON.stringify({ server: "configit", version: pkg.version, uptimeSeconds: Math.round((Date.now() - STARTED_AT) / 1000), agent: agent.name })),
    }),
    define({
      name: "skills_list",
      title: "Listar skills",
      description:
        "Lista as skills instaladas na máquina (pastas com SKILL.md dos agentes), com nome, descrição e pasta de origem. Use skill_read para abrir uma.",
      input: z.object({}),
      run: () => text(JSON.stringify(skills.list().map(({ name, description, source }) => ({ name, description, source })))),
    }),
    define({
      name: "skill_read",
      title: "Ler skill",
      description: "Devolve as instruções (SKILL.md) de uma skill pelo nome, o caminho da pasta e a lista de arquivos de apoio, que podem ser lidos pelo caminho.",
      input: z.object({ name: z.string().min(1).max(200).describe("Nome da skill, como aparece em skills_list") }),
      target: ({ name }) => name,
      run: ({ name }) => {
        const found = skills.read(name);
        if (!found) return text(`Skill "${name}" não encontrada. Use skills_list para ver os nomes.`, true);
        const files = found.files.filter((f) => f !== "SKILL.md");
        return text(`Pasta: ${found.skill.path}\n${files.length ? `Arquivos de apoio: ${files.join(", ")}\n` : ""}\n${found.content}`);
      },
    }),
    define({
      name: "memory_search",
      title: "Buscar na memória",
      description:
        "Busca nas notas compartilhadas entre os agentes desta máquina (preferências, regras, decisões, contexto de projetos). Sem consulta, lista as mais recentes. Use memory_read para o texto completo.",
      input: z.object({
        query: z.string().max(200).optional().describe("Texto a procurar no título e no corpo"),
        tag: z.string().max(40).optional().describe("Só notas com esta etiqueta"),
        limit: z.number().int().min(1).max(50).optional().describe("Máximo de notas (padrão 20)"),
      }),
      run: ({ query, tag, limit }) =>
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
    }),
    define({
      name: "memory_read",
      title: "Ler nota da memória",
      description: "Devolve uma nota da memória compartilhada pelo id, com título, etiquetas e texto completo.",
      input: z.object({ id: z.string().min(1).max(64).describe("Id da nota, como aparece em memory_search") }),
      target: ({ id }) => id,
      run: ({ id }) => {
        const m = memories.get(id);
        if (!m) return text(`Nota "${id}" não encontrada. Use memory_search para ver os ids.`, true);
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
    }),
    define({
      name: "memory_save",
      title: "Salvar nota na memória",
      description:
        "Cria uma nota na memória compartilhada, ou atualiza uma existente quando recebe o id. Guarde o que vale para outros agentes e conversas futuras: preferências do usuário, regras, decisões e contexto. Antes de criar, busque para não duplicar.",
      input: z.object({
        id: z.string().min(1).max(64).optional().describe("Id da nota a atualizar; sem id, cria uma nova"),
        ...memoryInput,
        tags: memoryInput.tags.optional().describe("Etiquetas curtas em minúsculas, ex.: regras, projeto"),
      }),
      target: ({ id }) => id ?? null,
      run: ({ id, title, body, tags }) => {
        if (id) {
          const updated = memories.update(id, { title, body, ...(tags ? { tags } : {}) }, agent.id);
          return updated ? text(JSON.stringify({ id: updated.id, saved: "updated" })) : text(`Nota "${id}" não encontrada.`, true);
        }
        const created = memories.create({ title, body, tags: tags ?? [], pinned: false }, agent.id);
        return text(JSON.stringify({ id: created.id, saved: "created" }));
      },
    }),
    define({
      name: "memory_delete",
      title: "Apagar nota da memória",
      description: "Apaga uma nota da memória compartilhada pelo id. Use só quando o usuário pedir ou a nota estiver errada.",
      input: z.object({ id: z.string().min(1).max(64).describe("Id da nota") }),
      target: ({ id }) => id,
      run: ({ id }) => (memories.remove(id) ? text(JSON.stringify({ id, deleted: true })) : text(`Nota "${id}" não encontrada.`, true)),
    }),
  ];
}

const toJsonSchema = (schema: z.ZodObject): Tool["inputSchema"] => {
  const { $schema: _, ...json } = z.toJSONSchema(schema) as Record<string, unknown>;
  return json as Tool["inputSchema"];
};

/**
 * Servidor MCP de um agente: as ferramentas próprias mais as dos conectores ligados (com prefixo).
 * Toda chamada, própria ou repassada, vai para o log de atividade.
 */
export function createMcpServer(deps: McpDeps): Server {
  const { agent, activity, connectors } = deps;
  const tools = localTools(deps);
  const server = new Server({ name: "configit", version: pkg.version }, { capabilities: { tools: {} } });

  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: [
      ...tools.map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: toJsonSchema(t.input) })),
      ...connectors.tools().map(({ connectorId: _c, original: _o, ...tool }) => tool),
    ],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request): Promise<CallToolResult> => {
    const { name, arguments: args } = request.params;
    const start = performance.now();
    let ok = false;
    let target: string | null = null;
    try {
      const local = tools.find((t) => t.name === name);
      if (local) {
        const parsed = local.input.safeParse(args ?? {});
        if (!parsed.success) return text(`Argumentos inválidos: ${parsed.error.issues.map((i) => `${i.path.join(".") || "entrada"}: ${i.message}`).join("; ")}`, true);
        target = local.target?.(parsed.data) ?? null;
        const result = await local.run(parsed.data);
        ok = !result.isError;
        return result;
      }
      const proxied = await connectors.call(name, args);
      if (!proxied) return text(`Ferramenta "${name}" não existe.`, true);
      target = proxied.connectorId;
      ok = !proxied.result.isError;
      return proxied.result;
    } finally {
      activity.record({ agentId: agent.id, tool: name, target, ok, durationMs: performance.now() - start });
    }
  });

  return server;
}
