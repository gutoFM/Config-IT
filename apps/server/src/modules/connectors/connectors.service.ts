import { auth, UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { FetchLike } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import pkg from "../../../package.json";
import { AppError, notFound } from "../../shared/errors";
import { StoredOAuthProvider } from "./connectors.oauth";
import type { ConnectorRecord, ConnectorsRepository } from "./connectors.repository";

/** Separador entre o prefixo do conector e o nome original da ferramenta. */
export const TOOL_SEPARATOR = "__";
const MAX_TOOL_NAME = 64;

interface ServiceDeps {
  repo: ConnectorsRepository;
  /** Endereço público do retorno OAuth, ex.: http://127.0.0.1:4319/oauth/callback */
  callbackUrl: string;
  fetch?: FetchLike;
}

const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error)).slice(0, 300);

/** Nome que os agentes veem: prefixo do conector + nome original, só com caracteres aceitos pelos clientes. */
const proxiedName = (slug: string, tool: string): string =>
  `${slug}${TOOL_SEPARATOR}${tool.replace(/[^a-zA-Z0-9_-]/g, "_")}`.slice(0, MAX_TOOL_NAME);

export function createConnectorsService({ repo, callbackUrl, fetch: fetchFn = fetch }: ServiceDeps) {
  /** Um cliente MCP aberto por conector, reaproveitado entre chamadas. */
  const clients = new Map<string, Client>();

  const provider = (id: string) => new StoredOAuthProvider(repo, id, callbackUrl);

  const dropClient = async (id: string): Promise<void> => {
    const client = clients.get(id);
    clients.delete(id);
    await client?.close().catch(() => undefined);
  };

  const open = async (connector: ConnectorRecord): Promise<Client> => {
    const cached = clients.get(connector.id);
    if (cached) return cached;
    const client = new Client({ name: "configit", version: pkg.version });
    const transport = new StreamableHTTPClientTransport(new URL(connector.url), {
      authProvider: connector.tokens ? provider(connector.id) : undefined,
      fetch: fetchFn,
    });
    await client.connect(transport);
    clients.set(connector.id, client);
    return client;
  };

  const markError = (id: string, message: string): void => repo.patch(id, { status: "error", lastError: message });

  /** Lê as ferramentas do servidor remoto e guarda para listar aos agentes sem abrir conexão a cada pedido. */
  const refreshTools = async (id: string): Promise<void> => {
    const connector = repo.get(id);
    if (!connector) throw notFound("Conector");
    try {
      const client = await open(connector);
      const tools: Tool[] = [];
      let cursor: string | undefined;
      do {
        const page = await client.listTools(cursor ? { cursor } : undefined);
        tools.push(...page.tools);
        cursor = page.nextCursor;
      } while (cursor);
      repo.patch(id, { tools, toolsAt: Date.now(), status: "connected", lastError: null });
    } catch (error) {
      await dropClient(id);
      markError(id, error instanceof UnauthorizedError ? "A autorização expirou. Religue o conector." : reason(error));
      throw error;
    }
  };

  /**
   * Começa (ou recomeça) a ligação. Servidor sem OAuth liga direto; com OAuth, devolve o endereço
   * de login para abrir no navegador. O retorno chega em `finish`.
   */
  const start = async (id: string): Promise<string | null> => {
    const connector = repo.get(id);
    if (!connector) throw notFound("Conector");
    await dropClient(id);

    if (!connector.tokens) {
      // Primeiro tenta sem autorização: alguns servidores MCP são abertos.
      try {
        await refreshTools(id);
        return null;
      } catch {
        await dropClient(id);
      }
    }

    const oauth = provider(id);
    try {
      const result = await auth(oauth, { serverUrl: connector.url, fetchFn });
      if (result === "AUTHORIZED") {
        await refreshTools(id);
        return null;
      }
      repo.patch(id, { status: "pending", lastError: null });
      return oauth.authorizationUrl?.toString() ?? null;
    } catch (error) {
      console.error("[connectors.start]", error);
      const message = `Não deu para autorizar: ${reason(error)}`;
      markError(id, message);
      throw new AppError(502, "CONNECTOR_AUTH", message);
    }
  };

  /** Retorno do navegador: troca o código pelo token e lê as ferramentas. */
  const finish = async (state: string, code: string): Promise<ConnectorRecord> => {
    const connector = repo.byState(state);
    if (!connector) throw new AppError(400, "INVALID_STATE", "Autorização desconhecida ou já usada.");
    repo.patch(connector.id, { oauthState: null });
    try {
      await auth(provider(connector.id), { serverUrl: connector.url, authorizationCode: code, fetchFn });
      repo.patch(connector.id, { codeVerifier: null });
      await refreshTools(connector.id);
    } catch (error) {
      console.error("[connectors.finish]", error);
      markError(connector.id, `Não deu para concluir a autorização: ${reason(error)}`);
    }
    return repo.get(connector.id) as ConnectorRecord;
  };

  /** Ferramentas de todos os conectores ligados, já com o prefixo de cada um. */
  const tools = (): (Tool & { connectorId: string; original: string })[] =>
    repo
      .list()
      .filter((c) => c.status === "connected")
      .flatMap((c) => c.tools.map((t) => ({ ...t, name: proxiedName(c.slug, t.name), connectorId: c.id, original: t.name })));

  /** Repassa a chamada ao servidor do conector. Tenta de novo uma vez com conexão nova se a primeira cair. */
  const call = async (name: string, args: Record<string, unknown> | undefined): Promise<{ result: CallToolResult; connectorId: string } | null> => {
    const tool = tools().find((t) => t.name === name);
    if (!tool) return null;
    for (let attempt = 0; ; attempt++) {
      const connector = repo.get(tool.connectorId) as ConnectorRecord;
      try {
        const client = await open(connector);
        const result = (await client.callTool({ name: tool.original, arguments: args ?? {} })) as CallToolResult;
        return { result, connectorId: connector.id };
      } catch (error) {
        await dropClient(connector.id);
        if (error instanceof UnauthorizedError) {
          markError(connector.id, "A autorização expirou. Religue o conector.");
          return { result: { content: [{ type: "text", text: `O conector ${connector.name} precisa ser religado no ConfigIT.` }], isError: true }, connectorId: connector.id };
        }
        if (attempt >= 1) {
          return { result: { content: [{ type: "text", text: `Falha no conector ${connector.name}: ${reason(error)}` }], isError: true }, connectorId: connector.id };
        }
      }
    }
  };

  const remove = async (id: string): Promise<boolean> => {
    await dropClient(id);
    return repo.remove(id);
  };

  return { start, finish, refreshTools, tools, call, remove };
}

export type ConnectorsService = ReturnType<typeof createConnectorsService>;
