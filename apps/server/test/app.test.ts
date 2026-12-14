import { beforeEach, describe, expect, test } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createApp } from "../src/app";
import { openDatabase } from "../src/db/connection";

const ADMIN = "a".repeat(40);
let app: ReturnType<typeof createApp>;

const adminFetch = (path: string, init: RequestInit = {}) =>
  app.request(path, {
    ...init,
    headers: { Authorization: `Bearer ${ADMIN}`, "Content-Type": "application/json", ...init.headers },
  });

async function createAgent(name: string): Promise<{ id: string; key: string }> {
  const res = await adminFetch("/v1/agents", { method: "POST", body: JSON.stringify({ name }) });
  const body = (await res.json()) as { agent: { id: string }; key: string };
  return { id: body.agent.id, key: body.key };
}

async function connectMcp(key: string): Promise<Client> {
  const client = new Client({ name: "test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL("http://configit.test/mcp"), {
    requestInit: { headers: { Authorization: `Bearer ${key}` } },
    fetch: async (input, init) => app.request(new Request(input, init)),
  });
  await client.connect(transport);
  return client;
}

beforeEach(() => {
  app = createApp({ db: openDatabase(":memory:"), adminToken: ADMIN });
});

describe("cors", () => {
  test("libera o app desktop no /health e no /v1, e não libera outras origens", async () => {
    const health = await app.request("/health", { headers: { Origin: "tauri://localhost" } });
    expect(health.headers.get("access-control-allow-origin")).toBe("tauri://localhost");

    const preflight = await app.request("/v1/agents", {
      method: "OPTIONS",
      headers: { Origin: "http://tauri.localhost", "Access-Control-Request-Method": "POST" },
    });
    expect(preflight.headers.get("access-control-allow-origin")).toBe("http://tauri.localhost");

    const evil = await app.request("/health", { headers: { Origin: "https://evil.example" } });
    expect(evil.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("admin", () => {
  test("recusa sem token ou com token errado", async () => {
    expect((await app.request("/v1/agents")).status).toBe(401);
    const wrong = await app.request("/v1/agents", { headers: { Authorization: "Bearer errado" } });
    expect(wrong.status).toBe(401);
  });

  test("cria, lista e revoga agente sem expor o hash", async () => {
    const { id, key } = await createAgent("Claude Code");
    expect(key).toStartWith("cit_");

    const list = (await (await adminFetch("/v1/agents")).json()) as { agents: Record<string, unknown>[] };
    expect(list.agents).toHaveLength(1);
    expect(list.agents[0]).not.toHaveProperty("keyHash");
    expect(JSON.stringify(list)).not.toContain(key);

    expect((await adminFetch(`/v1/agents/${id}`, { method: "DELETE" })).status).toBe(200);
    expect((await adminFetch(`/v1/agents/${id}`, { method: "DELETE" })).status).toBe(404);
  });

  test("valida o nome do agente", async () => {
    const res = await adminFetch("/v1/agents", { method: "POST", body: JSON.stringify({ name: "  " }) });
    expect(res.status).toBe(400);
  });
});

describe("mcp", () => {
  test("recusa chave inválida", async () => {
    const res = await app.request("/mcp", { method: "POST", headers: { Authorization: "Bearer cit_x" } });
    expect(res.status).toBe(401);
  });

  test("lista e chama configit_status, registrando a atividade", async () => {
    const { key } = await createAgent("Codex");
    const client = await connectMcp(key);

    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toContain("configit_status");

    const result = await client.callTool({ name: "configit_status" });
    const [content] = result.content as { type: string; text: string }[];
    expect(JSON.parse(content?.text ?? "{}")).toMatchObject({ server: "configit", agent: "Codex" });

    const activity = (await (await adminFetch("/v1/activity")).json()) as { activity: Record<string, unknown>[] };
    expect(activity.activity[0]).toMatchObject({ agentName: "Codex", tool: "configit_status", ok: true });
  });

  test("resume as chamadas por agente, hora e ferramenta", async () => {
    const { id, key } = await createAgent("Claude Code");
    const client = await connectMcp(key);
    await client.callTool({ name: "configit_status" });
    await client.callTool({ name: "configit_status" });

    const res = await adminFetch(`/v1/activity/summary?since=${Date.now() - 3_600_000}`);
    const body = (await res.json()) as {
      hours: { agentId: string; calls: number; errors: number; hourStart: number }[];
      tools: { agentId: string; tool: string; calls: number }[];
    };
    expect(body.hours.reduce((sum, h) => sum + h.calls, 0)).toBe(2);
    expect(body.hours.every((h) => h.agentId === id && h.errors === 0 && h.hourStart % 3_600_000 === 0)).toBe(true);
    expect(body.tools).toEqual([{ agentId: id, tool: "configit_status", calls: 2 }]);

    const future = (await (await adminFetch(`/v1/activity/summary?since=${Date.now() + 60_000}`)).json()) as {
      hours: unknown[];
    };
    expect(future.hours).toEqual([]);
  });

  test("chave revogada deixa de funcionar", async () => {
    const { id, key } = await createAgent("Cursor");
    await adminFetch(`/v1/agents/${id}`, { method: "DELETE" });
    const res = await app.request("/mcp", { method: "POST", headers: { Authorization: `Bearer ${key}` } });
    expect(res.status).toBe(401);
  });
});
