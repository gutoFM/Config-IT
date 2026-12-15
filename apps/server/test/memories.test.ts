import { beforeEach, describe, expect, test } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createApp } from "../src/app";
import { openDatabase } from "../src/db/connection";

const ADMIN = "a".repeat(40);
let app: ReturnType<typeof createApp>;

const adminFetch = (path: string, init: RequestInit = {}) =>
  app.request(path, { ...init, headers: { Authorization: `Bearer ${ADMIN}`, "Content-Type": "application/json" } });

async function connect(name: string): Promise<Client> {
  const res = await adminFetch("/v1/agents", { method: "POST", body: JSON.stringify({ name }) });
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

const json = <T>(result: unknown): T => JSON.parse((result as { content: { text: string }[] }).content[0]!.text) as T;

interface ListedMemory {
  id: string;
  title: string;
  tags: string[];
  pinned: boolean;
  createdBy: string | null;
  updatedBy: string | null;
  reads: number;
  readers: number;
}

beforeEach(() => {
  app = createApp({ db: openDatabase(":memory:"), adminToken: ADMIN });
});

describe("memória", () => {
  test("um agente grava e outro lê, com autoria e leituras contadas", async () => {
    const claude = await connect("Claude Code");
    const codex = await connect("Codex");

    const saved = json<{ id: string; saved: string }>(
      await claude.callTool({ name: "memoria_salvar", arguments: { title: "Porta fixa", body: "O servidor usa a porta 4319.", tags: ["Projeto"] } }),
    );
    expect(saved.saved).toBe("created");

    const found = json<{ id: string; snippet: string; updatedBy: string }[]>(
      await codex.callTool({ name: "memoria_buscar", arguments: { query: "4319" } }),
    );
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ id: saved.id, updatedBy: "Claude Code" });

    const read = json<{ body: string; tags: string[] }>(await codex.callTool({ name: "memoria_ler", arguments: { id: saved.id } }));
    expect(read).toMatchObject({ body: "O servidor usa a porta 4319.", tags: ["projeto"] });
    await claude.callTool({ name: "memoria_ler", arguments: { id: saved.id } });

    await codex.callTool({ name: "memoria_salvar", arguments: { id: saved.id, title: "Porta fixa", body: "Porta 4319, só em 127.0.0.1." } });

    const { memories, tags } = (await (await adminFetch("/v1/memories")).json()) as { memories: ListedMemory[]; tags: unknown[] };
    expect(memories[0]).toMatchObject({ createdBy: "Claude Code", updatedBy: "Codex", tags: ["projeto"], reads: 2, readers: 2 });
    expect(tags).toEqual([{ tag: "projeto", notes: 1 }]);
  });

  test("busca trata % e _ como texto, filtra por etiqueta e põe as fixadas primeiro", async () => {
    const post = (body: object) => adminFetch("/v1/memories", { method: "POST", body: JSON.stringify(body) });
    await post({ title: "Desconto de 10%", body: "a", tags: ["preco"] });
    await post({ title: "Outra", body: "b", tags: ["regras"] });
    const pinned = (await (await post({ title: "Fixada", body: "c", pinned: true })).json()) as { memory: { id: string; createdBy: null } };
    expect(pinned.memory.createdBy).toBeNull();

    const list = async (q: string) => ((await (await adminFetch(`/v1/memories?${q}`)).json()) as { memories: ListedMemory[] }).memories;
    expect((await list("q=%25")).map((m) => m.title)).toEqual(["Desconto de 10%"]);
    expect((await list("tag=regras")).map((m) => m.title)).toEqual(["Outra"]);
    expect((await list(""))[0]?.title).toBe("Fixada");
  });

  test("edita e apaga pelo app; recusa etiqueta inválida e id que não existe", async () => {
    const created = (await (await adminFetch("/v1/memories", { method: "POST", body: JSON.stringify({ title: "A", body: "x" }) })).json()) as {
      memory: { id: string };
    };
    const id = created.memory.id;
    const patched = await adminFetch(`/v1/memories/${id}`, { method: "PATCH", body: JSON.stringify({ pinned: true, tags: ["nova"] }) });
    expect(((await patched.json()) as { memory: { pinned: boolean; title: string } }).memory).toMatchObject({ pinned: true, title: "A" });

    const bad = await adminFetch("/v1/memories", { method: "POST", body: JSON.stringify({ title: "B", body: "", tags: ["<script>"] }) });
    expect(bad.status).toBe(400);

    expect((await adminFetch(`/v1/memories/${id}`, { method: "DELETE" })).status).toBe(200);
    expect((await adminFetch(`/v1/memories/${id}`, { method: "DELETE" })).status).toBe(404);

    const client = await connect("Cursor");
    const missing = await client.callTool({ name: "memoria_ler", arguments: { id } });
    expect(missing.isError).toBe(true);
  });
});
