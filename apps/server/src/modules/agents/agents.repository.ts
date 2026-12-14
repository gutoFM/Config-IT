import type { Database } from "bun:sqlite";
import { generateAgentKey, hashKey } from "../../shared/crypto";

export interface Agent {
  id: string;
  name: string;
  keyPrefix: string;
  createdAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
}

interface AgentRow {
  id: string;
  name: string;
  key_prefix: string;
  created_at: number;
  last_used_at: number | null;
  revoked_at: number | null;
}

const toAgent = (row: AgentRow): Agent => ({
  id: row.id,
  name: row.name,
  keyPrefix: row.key_prefix,
  createdAt: row.created_at,
  lastUsedAt: row.last_used_at,
  revokedAt: row.revoked_at,
});

export function createAgentsRepository(db: Database) {
  const listQuery = db.query<AgentRow, []>("SELECT * FROM agents ORDER BY revoked_at IS NOT NULL, created_at DESC");
  const byHashQuery = db.query<AgentRow, [string]>("SELECT * FROM agents WHERE key_hash = ? AND revoked_at IS NULL");
  const insert = db.query(
    "INSERT INTO agents (id, name, key_hash, key_prefix, created_at) VALUES ($id, $name, $hash, $prefix, $now)",
  );
  const revoke = db.query<AgentRow, [number, string]>(
    "UPDATE agents SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL RETURNING *",
  );
  const touch = db.query("UPDATE agents SET last_used_at = ? WHERE id = ?");

  return {
    list: (): Agent[] => listQuery.all().map(toAgent),

    create(name: string): { agent: Agent; key: string } {
      const key = generateAgentKey();
      const row: AgentRow = {
        id: crypto.randomUUID(),
        name,
        key_prefix: key.slice(0, 10),
        created_at: Date.now(),
        last_used_at: null,
        revoked_at: null,
      };
      insert.run({ id: row.id, name, hash: hashKey(key), prefix: row.key_prefix, now: row.created_at });
      return { agent: toAgent(row), key };
    },

    revoke(id: string): Agent | null {
      const row = revoke.get(Date.now(), id);
      return row ? toAgent(row) : null;
    },

    authenticate(key: string): Agent | null {
      const row = byHashQuery.get(hashKey(key));
      if (!row) return null;
      touch.run(Date.now(), row.id);
      return toAgent(row);
    },
  };
}

export type AgentsRepository = ReturnType<typeof createAgentsRepository>;
