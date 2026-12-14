import type { ActivitySummary } from "./types";

const HOURS_IN_DAY = 24;

/** Meia-noite de hoje no fuso da máquina, em ms. */
export function startOfToday(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
}

/** Chamadas de hoje por hora local (0 a 23), de um agente ou de todos. */
export function callsByHour(summary: ActivitySummary | null, agentId?: string): number[] {
  const hours = new Array<number>(HOURS_IN_DAY).fill(0);
  const today = startOfToday();
  for (const bucket of summary?.hours ?? []) {
    if (agentId && bucket.agentId !== agentId) continue;
    if (bucket.hourStart < today) continue;
    const hour = new Date(bucket.hourStart).getHours();
    hours[hour] += bucket.calls;
  }
  return hours;
}

export function errorsToday(summary: ActivitySummary | null, agentId?: string): number {
  const today = startOfToday();
  return (summary?.hours ?? [])
    .filter((b) => b.hourStart >= today && (!agentId || b.agentId === agentId))
    .reduce((sum, b) => sum + b.errors, 0);
}

export function topTools(summary: ActivitySummary | null, agentId: string, limit = 3): { tool: string; calls: number }[] {
  return (summary?.tools ?? []).filter((t) => t.agentId === agentId).slice(0, limit);
}
