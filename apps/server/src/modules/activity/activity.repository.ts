import type { Database } from "bun:sqlite";

export interface ActivityEntry {
  id: number;
  agentId: string;
  agentName: string;
  tool: string;
  ok: boolean;
  durationMs: number;
  createdAt: number;
}

/** Chamadas de um agente numa hora cheia (hourStart em ms, UTC). */
export interface HourBucket {
  agentId: string;
  hourStart: number;
  calls: number;
  errors: number;
}

export interface ToolCount {
  agentId: string;
  tool: string;
  calls: number;
}

export interface TargetUsage {
  target: string;
  recent: number;
  lastAt: number;
}

const HOUR_MS = 3_600_000;

interface ActivityRow {
  id: number;
  agent_id: string;
  agent_name: string;
  tool: string;
  ok: number;
  duration_ms: number;
  created_at: number;
}

export function createActivityRepository(db: Database) {
  const insert = db.query(
    "INSERT INTO activity (agent_id, tool, target, ok, duration_ms, created_at) VALUES ($agentId, $tool, $target, $ok, $durationMs, $now)",
  );
  const recent = db.query<ActivityRow, [number]>(
    `SELECT a.*, g.name AS agent_name FROM activity a JOIN agents g ON g.id = a.agent_id
     ORDER BY a.created_at DESC, a.id DESC LIMIT ?`,
  );

  const byHour = db.query<{ agent_id: string; hour_start: number; calls: number; errors: number }, [number, number]>(
    `SELECT agent_id, (created_at / ?1) * ?1 AS hour_start, COUNT(*) AS calls, SUM(ok = 0) AS errors
     FROM activity WHERE created_at >= ?2 GROUP BY agent_id, hour_start ORDER BY hour_start`,
  );
  const byTool = db.query<{ agent_id: string; tool: string; calls: number }, [number]>(
    `SELECT agent_id, tool, COUNT(*) AS calls FROM activity WHERE created_at >= ?
     GROUP BY agent_id, tool ORDER BY calls DESC`,
  );

  const byTarget = db.query<{ target: string; recent: number; last_at: number }, [string, number]>(
    `SELECT target, SUM(created_at >= ?2) AS recent, MAX(created_at) AS last_at
     FROM activity WHERE tool = ?1 AND ok = 1 AND target IS NOT NULL GROUP BY target`,
  );

  const readers = db.query<{ target: string; calls: number; agents: number }, [string]>(
    `SELECT target, COUNT(*) AS calls, COUNT(DISTINCT agent_id) AS agents
     FROM activity WHERE tool = ? AND ok = 1 AND target IS NOT NULL GROUP BY target`,
  );

  return {
    /** Quantas vezes cada alvo foi chamado com sucesso e por quantos agentes diferentes. */
    targetReaders: (tool: string): { target: string; calls: number; agents: number }[] => readers.all(tool),

    /** Uso de cada alvo de uma ferramenta: chamadas desde `since` e a última de todas. */
    targetUsage(tool: string, since: number): TargetUsage[] {
      return byTarget.all(tool, since).map((r) => ({ target: r.target, recent: r.recent, lastAt: r.last_at }));
    },

    /** Totais desde `since` (ms): por agente e hora, e por agente e ferramenta. */
    summary(since: number): { hours: HourBucket[]; tools: ToolCount[] } {
      return {
        hours: byHour.all(HOUR_MS, since).map((r) => ({
          agentId: r.agent_id,
          hourStart: r.hour_start,
          calls: r.calls,
          errors: r.errors,
        })),
        tools: byTool.all(since).map((r) => ({ agentId: r.agent_id, tool: r.tool, calls: r.calls })),
      };
    },

    record(entry: { agentId: string; tool: string; target?: string | null; ok: boolean; durationMs: number }): void {
      insert.run({
        agentId: entry.agentId,
        tool: entry.tool,
        target: entry.target ?? null,
        ok: entry.ok ? 1 : 0,
        durationMs: Math.round(entry.durationMs),
        now: Date.now(),
      });
    },

    recent: (limit = 100): ActivityEntry[] =>
      recent.all(limit).map((row) => ({
        id: row.id,
        agentId: row.agent_id,
        agentName: row.agent_name,
        tool: row.tool,
        ok: row.ok === 1,
        durationMs: row.duration_ms,
        createdAt: row.created_at,
      })),
  };
}

export type ActivityRepository = ReturnType<typeof createActivityRepository>;
