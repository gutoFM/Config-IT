import type { Database } from "bun:sqlite";
import type { MemoryInput, MemoryPatch } from "./memories.schema";

/** Nota compartilhada: o que um agente (ou você, pelo app) grava, os outros leem. */
export interface Memory {
  id: string;
  title: string;
  body: string;
  tags: string[];
  pinned: boolean;
  /** Nome do agente que escreveu; null quando foi pelo app. */
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: number;
  updatedAt: number;
}

interface MemoryRow {
  id: string;
  title: string;
  body: string;
  tags: string;
  pinned: number;
  created_by_name: string | null;
  updated_by_name: string | null;
  created_at: number;
  updated_at: number;
}

const SELECT = `SELECT m.*, c.name AS created_by_name, u.name AS updated_by_name FROM memories m
  LEFT JOIN agents c ON c.id = m.created_by LEFT JOIN agents u ON u.id = m.updated_by`;

const toMemory = (row: MemoryRow): Memory => ({
  id: row.id,
  title: row.title,
  body: row.body,
  tags: JSON.parse(row.tags) as string[],
  pinned: row.pinned === 1,
  createdBy: row.created_by_name,
  updatedBy: row.updated_by_name,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** Escapa % e _ para a busca por LIKE tratar o texto como literal. */
const likePattern = (text: string): string => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export function createMemoriesRepository(db: Database) {
  const search = db.query<MemoryRow, [string | null, string | null, number]>(
    `${SELECT}
     WHERE (?1 IS NULL OR m.title LIKE ?1 ESCAPE '\\' OR m.body LIKE ?1 ESCAPE '\\')
       AND (?2 IS NULL OR EXISTS (SELECT 1 FROM json_each(m.tags) WHERE value = ?2))
     ORDER BY m.pinned DESC, m.updated_at DESC LIMIT ?3`,
  );
  const byId = db.query<MemoryRow, [string]>(`${SELECT} WHERE m.id = ?`);
  const insert = db.query(
    `INSERT INTO memories (id, title, body, tags, pinned, created_by, updated_by, created_at, updated_at)
     VALUES ($id, $title, $body, $tags, $pinned, $agentId, $agentId, $now, $now)`,
  );
  const update = db.query(
    `UPDATE memories SET title = $title, body = $body, tags = $tags, pinned = $pinned, updated_by = $agentId, updated_at = $now
     WHERE id = $id`,
  );
  const remove = db.query("DELETE FROM memories WHERE id = ?");
  const allTags = db.query<{ value: string; notes: number }, []>(
    "SELECT value, COUNT(*) AS notes FROM memories, json_each(memories.tags) GROUP BY value ORDER BY notes DESC, value",
  );

  const get = (id: string): Memory | null => {
    const row = byId.get(id);
    return row ? toMemory(row) : null;
  };

  return {
    get,

    search({ query, tag, limit = 100 }: { query?: string; tag?: string; limit?: number } = {}): Memory[] {
      const q = query?.trim();
      return search.all(q ? likePattern(q) : null, tag ?? null, limit).map(toMemory);
    },

    tags: (): { tag: string; notes: number }[] => allTags.all().map((r) => ({ tag: r.value, notes: r.notes })),

    /** `agentId` null quando a nota vem do app. */
    create(input: MemoryInput, agentId: string | null): Memory {
      const id = crypto.randomUUID();
      insert.run({
        id,
        title: input.title,
        body: input.body,
        tags: JSON.stringify([...new Set(input.tags)]),
        pinned: input.pinned ? 1 : 0,
        agentId,
        now: Date.now(),
      });
      return get(id) as Memory;
    },

    update(id: string, patch: MemoryPatch, agentId: string | null): Memory | null {
      const current = get(id);
      if (!current) return null;
      const next = { ...current, ...patch };
      update.run({
        id,
        title: next.title,
        body: next.body,
        tags: JSON.stringify([...new Set(next.tags)]),
        pinned: next.pinned ? 1 : 0,
        agentId,
        now: Date.now(),
      });
      return get(id);
    },

    remove: (id: string): boolean => remove.run(id).changes > 0,
  };
}

export type MemoriesRepository = ReturnType<typeof createMemoriesRepository>;
