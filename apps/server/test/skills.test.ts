import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createApp } from "../src/app";
import { openDatabase } from "../src/db/connection";
import { parseFrontmatter } from "../src/modules/skills/skills.catalog";

const ADMIN = "a".repeat(40);
let root: string;
let first: string;
let second: string;

function skill(dir: string, folder: string, frontmatter: string, extra: Record<string, string> = {}): void {
  mkdirSync(join(dir, folder), { recursive: true });
  writeFileSync(join(dir, folder, "SKILL.md"), `---\n${frontmatter}\n---\n\nCorpo de ${folder}.`);
  for (const [file, body] of Object.entries(extra)) {
    mkdirSync(join(dir, folder, file, ".."), { recursive: true });
    writeFileSync(join(dir, folder, file), body);
  }
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "configit-skills-"));
  first = join(root, "claude");
  second = join(root, "agents");
  skill(first, "revisar", "name: revisar\ndescription: Revisa pull requests.", { "references/lista.md": "x" });
  skill(first, "sem-nome", "description: 'Usa o nome da pasta.'");
  skill(second, "revisar", "name: revisar\ndescription: Versão de outra pasta.");
  skill(second, "longa", "name: longa\ndescription: >\n  Primeira linha\n  e segunda.");
  mkdirSync(join(second, "sem-skill-md"), { recursive: true });
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

function setup() {
  const app = createApp({ db: openDatabase(":memory:"), adminToken: ADMIN, skillDirs: [first, second, join(root, "nao-existe")] });
  const adminFetch = (path: string, init: RequestInit = {}) =>
    app.request(path, { ...init, headers: { Authorization: `Bearer ${ADMIN}`, "Content-Type": "application/json" } });
  const connect = async (): Promise<Client> => {
    const res = await adminFetch("/v1/agents", { method: "POST", body: JSON.stringify({ name: "Teste" }) });
    const { key } = (await res.json()) as { key: string };
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL("http://configit.test/mcp"), {
        requestInit: { headers: { Authorization: `Bearer ${key}` } },
        fetch: async (input, init) => app.request(new Request(input, init)),
      }),
    );
    return client;
  };
  return { adminFetch, connect };
}

const textOf = (result: unknown): string => ((result as { content: { text: string }[] }).content[0] as { text: string }).text;

describe("skills", () => {
  test("lê o cabeçalho em linha, com aspas e em bloco", () => {
    expect(parseFrontmatter("---\nname: a\ndescription: \"b c\"\n---")).toEqual({ name: "a", description: "b c" });
    expect(parseFrontmatter("---\ndescription: >\n  um\n  dois\n---").description).toBe("um dois");
    expect(parseFrontmatter("sem cabeçalho")).toEqual({});
  });

  test("lista as skills das pastas, ignora pasta sem SKILL.md e pasta inexistente", async () => {
    const { adminFetch } = setup();
    const { skills } = (await (await adminFetch("/v1/skills")).json()) as {
      skills: { name: string; description: string; path: string; usesWeek: number; lastUsedAt: number | null }[];
    };
    expect(skills.map((s) => s.name)).toEqual(["revisar", "sem-nome", "longa", "revisar"]);
    expect(skills[1]?.description).toBe("Usa o nome da pasta.");
    expect(skills[2]?.description).toBe("Primeira linha e segunda.");
    expect(skills.every((s) => s.usesWeek === 0 && s.lastUsedAt === null)).toBe(true);
  });

  test("o agente lista e lê pelo MCP, e a leitura conta como uso da skill", async () => {
    const { adminFetch, connect } = setup();
    const client = await connect();

    const listed = JSON.parse(textOf(await client.callTool({ name: "skills_listar" }))) as { name: string }[];
    expect(listed).toHaveLength(4);

    const read = await client.callTool({ name: "skill_ler", arguments: { name: "revisar" } });
    expect(read.isError).toBeFalsy();
    expect(textOf(read)).toContain(join(first, "revisar"));
    expect(textOf(read)).toContain("references/lista.md");
    expect(textOf(read)).toContain("Corpo de revisar.");

    const missing = await client.callTool({ name: "skill_ler", arguments: { name: "../../etc/passwd" } });
    expect(missing.isError).toBe(true);

    const { skills } = (await (await adminFetch("/v1/skills")).json()) as { skills: { name: string; usesWeek: number }[] };
    expect(skills.find((s) => s.name === "revisar")?.usesWeek).toBe(1);
    expect(skills.find((s) => s.name === "longa")?.usesWeek).toBe(0);

    const { activity } = (await (await adminFetch("/v1/activity")).json()) as { activity: { tool: string; ok: boolean }[] };
    expect(activity.map((a) => [a.tool, a.ok])).toEqual([
      ["skill_ler", false],
      ["skill_ler", true],
      ["skills_listar", true],
    ]);
  });
});
