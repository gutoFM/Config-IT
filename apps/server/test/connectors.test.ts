import { beforeEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Hono } from "hono";
import { z } from "zod";
import { createApp } from "../src/app";
import { openDatabase } from "../src/db/connection";

const ADMIN = "a".repeat(40);
const ACCESS = "access-token-1";

/** Servidor MCP remoto de mentira: OAuth com descoberta, registro automático, PKCE e uma ferramenta. */
function fakeRemote(origin: string, { requireAuth }: { requireAuth: boolean }) {
  const state = { challenge: "", registered: 0 };
  const mcp = async (req: Request) => {
    const server = new McpServer({ name: "remoto", version: "1.0.0" });
    server.registerTool("create_issue", { description: "Cria uma issue", inputSchema: { title: z.string() } }, ({ title }) => ({
      content: [{ type: "text", text: `issue: ${title}` }],
    }));
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    await server.connect(transport);
    return transport.handleRequest(req);
  };
  const app = new Hono()
    .get("/.well-known/oauth-protected-resource/*", (c) => c.json({ resource: `${origin}/mcp`, authorization_servers: [origin] }))
    .get("/.well-known/oauth-protected-resource", (c) => c.json({ resource: `${origin}/mcp`, authorization_servers: [origin] }))
    .get("/.well-known/oauth-authorization-server", (c) =>
      c.json({
        issuer: origin,
        authorization_endpoint: `${origin}/authorize`,
        token_endpoint: `${origin}/token`,
        registration_endpoint: `${origin}/register`,
        response_types_supported: ["code"],
        grant_types_supported: ["authorization_code", "refresh_token"],
        code_challenge_methods_supported: ["S256"],
        token_endpoint_auth_methods_supported: ["none"],
      }),
    )
    .post("/register", async (c) => {
      state.registered++;
      return c.json({ ...((await c.req.json()) as Record<string, unknown>), client_id: "cliente-1" }, 201);
    })
    .post("/token", async (c) => {
      const form = await c.req.parseBody();
      const hashed = createHash("sha256").update(String(form.code_verifier)).digest("base64url");
      if (form.code !== "codigo-1" || hashed !== state.challenge) return c.json({ error: "invalid_grant" }, 400);
      return c.json({ access_token: ACCESS, token_type: "Bearer", expires_in: 3600, refresh_token: "refresh-1" });
    })
    .all("/mcp", async (c) => {
      if (requireAuth && c.req.header("authorization") !== `Bearer ${ACCESS}`) {
        return c.text("unauthorized", 401, { "WWW-Authenticate": `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"` });
      }
      return mcp(c.req.raw);
    });
  return { app, state };
}

let app: ReturnType<typeof createApp>;
let remote: ReturnType<typeof fakeRemote>;

beforeEach(() => {
  remote = fakeRemote("https://remoto.test", { requireAuth: true });
  const open = fakeRemote("https://aberto.test", { requireAuth: false });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    const target = new URL(req.url).host === "aberto.test" ? open.app : remote.app;
    return target.fetch(req);
  }) as typeof fetch;
  app = createApp({ db: openDatabase(":memory:"), adminToken: ADMIN, publicUrl: "http://configit.test", fetch: fetchFn });
});

const adminFetch = (path: string, init: RequestInit = {}) =>
  app.request(path, { ...init, headers: { Authorization: `Bearer ${ADMIN}`, "Content-Type": "application/json" } });

async function connectAgent(): Promise<Client> {
  const res = await adminFetch("/v1/agents", { method: "POST", body: JSON.stringify({ name: "Claude Code" }) });
  const { key } = (await res.json()) as { key: string };
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://configit.test/mcp"), {
      requestInit: { headers: { Authorization: `Bearer ${key}` } },
      fetch: async (input, init) => app.request(new Request(input, init)),
    }),
  );
  return client;
}

interface ConnectorJson {
  id: string;
  status: string;
  slug: string;
  authorized: boolean;
  tools: { name: string }[];
}

describe("conectores", () => {
  test("OAuth de ponta a ponta: login, retorno, ferramentas com prefixo e chamada repassada", async () => {
    const created = await adminFetch("/v1/connectors", { method: "POST", body: JSON.stringify({ name: "Linear Teste", url: "https://remoto.test/mcp" }) });
    expect(created.status).toBe(201);
    const { connector, authorizationUrl } = (await created.json()) as { connector: ConnectorJson; authorizationUrl: string };
    expect(connector.status).toBe("pending");
    expect(remote.state.registered).toBe(1);

    const authorize = new URL(authorizationUrl);
    expect(authorize.origin + authorize.pathname).toBe("https://remoto.test/authorize");
    expect(authorize.searchParams.get("code_challenge_method")).toBe("S256");
    expect(authorize.searchParams.get("redirect_uri")).toBe("http://configit.test/oauth/callback");
    remote.state.challenge = authorize.searchParams.get("code_challenge") as string;

    const state = authorize.searchParams.get("state") as string;
    const callback = await app.request(`/oauth/callback?state=${encodeURIComponent(state)}&code=codigo-1`);
    expect(callback.status).toBe(200);
    expect(await callback.text()).toContain("Linear Teste ligado");

    // O mesmo state não serve duas vezes.
    expect((await app.request(`/oauth/callback?state=${encodeURIComponent(state)}&code=codigo-1`)).status).toBe(400);

    const listRes = await adminFetch("/v1/connectors");
    const listText = await listRes.text();
    expect(listText).not.toContain(ACCESS);
    expect(listText).not.toContain("refresh-1");
    const [ready] = (JSON.parse(listText) as { connectors: ConnectorJson[] }).connectors;
    expect(ready).toMatchObject({ status: "connected", slug: "linear_teste", authorized: true, tools: [{ name: "create_issue" }] });

    const agent = await connectAgent();
    const { tools } = await agent.listTools();
    expect(tools.map((t) => t.name)).toContain("linear_teste__create_issue");
    const called = await agent.callTool({ name: "linear_teste__create_issue", arguments: { title: "Porta 4319" } });
    expect((called.content as { text: string }[])[0]?.text).toBe("issue: Porta 4319");

    const { activity } = (await (await adminFetch("/v1/activity")).json()) as { activity: { tool: string; ok: boolean }[] };
    expect(activity[0]).toMatchObject({ tool: "linear_teste__create_issue", ok: true });
  });

  test("servidor sem OAuth liga direto, e endereço inseguro é recusado", async () => {
    const res = await adminFetch("/v1/connectors", { method: "POST", body: JSON.stringify({ name: "Aberto", url: "https://aberto.test/mcp" }) });
    const body = (await res.json()) as { connector: ConnectorJson; authorizationUrl: string | null };
    expect(body.authorizationUrl).toBeNull();
    expect(body.connector).toMatchObject({ status: "connected", authorized: false, tools: [{ name: "create_issue" }] });

    const insecure = await adminFetch("/v1/connectors", { method: "POST", body: JSON.stringify({ name: "X", url: "http://example.com/mcp" }) });
    expect(insecure.status).toBe(400);
  });

  test("retorno com state desconhecido não liga nada; ferramenta inexistente dá erro; desligar remove as ferramentas", async () => {
    expect((await app.request("/oauth/callback?state=inventado&code=x")).status).toBe(400);

    const res = await adminFetch("/v1/connectors", { method: "POST", body: JSON.stringify({ name: "Aberto", url: "https://aberto.test/mcp" }) });
    const { connector } = (await res.json()) as { connector: ConnectorJson };
    const agent = await connectAgent();
    expect((await agent.callTool({ name: "nada__x" })).isError).toBe(true);

    expect((await adminFetch(`/v1/connectors/${connector.id}`, { method: "DELETE" })).status).toBe(200);
    const { tools } = await agent.listTools();
    expect(tools.some((t) => t.name.startsWith("aberto__"))).toBe(false);
  });
});
