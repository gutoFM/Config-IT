import type { Database } from "bun:sqlite";
import type { OAuthClientInformationMixed, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";

/** pending: esperando o login no navegador; connected: ferramentas disponíveis; error: precisa religar. */
export type ConnectorStatus = "pending" | "connected" | "error";

export interface ConnectorRecord {
  id: string;
  name: string;
  slug: string;
  url: string;
  status: ConnectorStatus;
  lastError: string | null;
  clientInfo: OAuthClientInformationMixed | null;
  tokens: OAuthTokens | null;
  codeVerifier: string | null;
  oauthState: string | null;
  tools: Tool[];
  toolsAt: number | null;
  createdAt: number;
  updatedAt: number;
}

/** O que sai para o app: nunca tokens, verificador ou dados do cliente OAuth. */
export interface ConnectorView {
  id: string;
  name: string;
  slug: string;
  url: string;
  status: ConnectorStatus;
  lastError: string | null;
  authorized: boolean;
  tools: { name: string; description: string }[];
  toolsAt: number | null;
  createdAt: number;
}

interface ConnectorRow {
  id: string;
  name: string;
  slug: string;
  url: string;
  status: ConnectorStatus;
  last_error: string | null;
  client_info: string | null;
  tokens: string | null;
  code_verifier: string | null;
  oauth_state: string | null;
  tools: string;
  tools_at: number | null;
  created_at: number;
  updated_at: number;
}

const parse = <T>(text: string | null): T | null => (text ? (JSON.parse(text) as T) : null);

const toRecord = (row: ConnectorRow): ConnectorRecord => ({
  id: row.id,
  name: row.name,
  slug: row.slug,
  url: row.url,
  status: row.status,
  lastError: row.last_error,
  clientInfo: parse(row.client_info),
  tokens: parse(row.tokens),
  codeVerifier: row.code_verifier,
  oauthState: row.oauth_state,
  tools: JSON.parse(row.tools) as Tool[],
  toolsAt: row.tools_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const toView = (c: ConnectorRecord): ConnectorView => ({
  id: c.id,
  name: c.name,
  slug: c.slug,
  url: c.url,
  status: c.status,
  lastError: c.lastError,
  authorized: c.tokens !== null,
  tools: c.tools.map((t) => ({ name: t.name, description: t.description ?? "" })),
  toolsAt: c.toolsAt,
  createdAt: c.createdAt,
});

/** Campos que podem ser alterados; JSON é serializado aqui. */
export interface ConnectorPatch {
  status?: ConnectorStatus;
  lastError?: string | null;
  clientInfo?: OAuthClientInformationMixed | null;
  tokens?: OAuthTokens | null;
  codeVerifier?: string | null;
  oauthState?: string | null;
  tools?: Tool[];
  toolsAt?: number | null;
}

const COLUMN: Record<keyof ConnectorPatch, [string, (v: never) => unknown]> = {
  status: ["status", (v) => v],
  lastError: ["last_error", (v) => v],
  clientInfo: ["client_info", (v) => (v ? JSON.stringify(v) : null)],
  tokens: ["tokens", (v) => (v ? JSON.stringify(v) : null)],
  codeVerifier: ["code_verifier", (v) => v],
  oauthState: ["oauth_state", (v) => v],
  tools: ["tools", (v) => JSON.stringify(v)],
  toolsAt: ["tools_at", (v) => v],
};

export function createConnectorsRepository(db: Database) {
  const list = db.query<ConnectorRow, []>("SELECT * FROM connectors ORDER BY created_at");
  const byId = db.query<ConnectorRow, [string]>("SELECT * FROM connectors WHERE id = ?");
  const byState = db.query<ConnectorRow, [string]>("SELECT * FROM connectors WHERE oauth_state = ?");
  const slugTaken = db.query<{ n: number }, [string]>("SELECT COUNT(*) AS n FROM connectors WHERE slug = ?");
  const insert = db.query(
    `INSERT INTO connectors (id, name, slug, url, status, created_at, updated_at)
     VALUES ($id, $name, $slug, $url, 'pending', $now, $now)`,
  );
  const remove = db.query("DELETE FROM connectors WHERE id = ?");

  const get = (id: string): ConnectorRecord | null => {
    const row = byId.get(id);
    return row ? toRecord(row) : null;
  };

  /** Prefixo das ferramentas: nome sem acento, minúsculo, só letras, números e _, até 20; repete com _2, _3... */
  const uniqueSlug = (name: string): string => {
    const base =
      name
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 20) || "conector";
    let slug = base;
    for (let n = 2; (slugTaken.get(slug)?.n ?? 0) > 0; n++) slug = `${base}_${n}`;
    return slug;
  };

  return {
    get,
    list: (): ConnectorRecord[] => list.all().map(toRecord),
    byState: (state: string): ConnectorRecord | null => {
      const row = byState.get(state);
      return row ? toRecord(row) : null;
    },

    create(name: string, url: string): ConnectorRecord {
      const id = crypto.randomUUID();
      insert.run({ id, name, slug: uniqueSlug(name), url, now: Date.now() });
      return get(id) as ConnectorRecord;
    },

    patch(id: string, patch: ConnectorPatch): void {
      const entries = Object.entries(patch) as [keyof ConnectorPatch, unknown][];
      if (entries.length === 0) return;
      const sets = entries.map(([key]) => `${COLUMN[key][0]} = ?`).join(", ");
      const values = entries.map(([key, value]) => COLUMN[key][1](value as never));
      db.query(`UPDATE connectors SET ${sets}, updated_at = ? WHERE id = ?`).run(...(values as never[]), Date.now() as never, id as never);
    },

    remove: (id: string): boolean => remove.run(id).changes > 0,
  };
}

export type ConnectorsRepository = ReturnType<typeof createConnectorsRepository>;
