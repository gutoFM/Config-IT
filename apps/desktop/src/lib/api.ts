import { invoke } from "@tauri-apps/api/core";
import { ApiError } from "./errors";
import type { ActivityEntry, ActivitySummary, Agent, Connector, Memory, MemoryDraft, ServerInfo, Skill } from "./types";

const HEALTH_ATTEMPTS = 40;
const HEALTH_INTERVAL_MS = 250;

let info: ServerInfo | null = null;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!info) throw new Error("Servidor ainda não iniciado");
  const res = await fetch(info.url + path, {
    ...init,
    headers: { Authorization: `Bearer ${info.adminToken}`, "Content-Type": "application/json" },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, body?.error?.code ?? "UNKNOWN", body?.error?.message ?? res.statusText);
  }
  return body as T;
}

/** Busca URL e token do servidor local e espera ele responder no /health. */
export async function connectServer(): Promise<ServerInfo> {
  info = await invoke<ServerInfo>("server_info");
  for (let attempt = 0; attempt < HEALTH_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(`${info.url}/health`);
      if (res.ok) return info;
    } catch (error) {
      if (attempt === HEALTH_ATTEMPTS - 1) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, HEALTH_INTERVAL_MS));
  }
  throw new Error("Servidor local não respondeu");
}

export const api = {
  listAgents: () => request<{ agents: Agent[] }>("/v1/agents").then((r) => r.agents),
  createAgent: (name: string) =>
    request<{ agent: Agent; key: string }>("/v1/agents", { method: "POST", body: JSON.stringify({ name }) }),
  revokeAgent: (id: string) => request<{ agent: Agent }>(`/v1/agents/${id}`, { method: "DELETE" }),
  listActivity: (limit = 100) =>
    request<{ activity: ActivityEntry[] }>(`/v1/activity?limit=${limit}`).then((r) => r.activity),
  activitySummary: (since: number) => request<ActivitySummary>(`/v1/activity/summary?since=${since}`),
  listMemories: (q = "", tag: string | null = null) => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (tag) params.set("tag", tag);
    return request<{ memories: Memory[]; tags: { tag: string; notes: number }[] }>(`/v1/memories?${params}`);
  },
  createMemory: (draft: MemoryDraft) =>
    request<{ memory: Memory }>("/v1/memories", { method: "POST", body: JSON.stringify(draft) }).then((r) => r.memory),
  updateMemory: (id: string, patch: Partial<MemoryDraft>) =>
    request<{ memory: Memory }>(`/v1/memories/${id}`, { method: "PATCH", body: JSON.stringify(patch) }).then((r) => r.memory),
  deleteMemory: (id: string) => request<{ ok: true }>(`/v1/memories/${id}`, { method: "DELETE" }),
  listConnectors: () => request<{ connectors: Connector[] }>("/v1/connectors").then((r) => r.connectors),
  createConnector: (name: string, url: string) =>
    request<{ connector: Connector; authorizationUrl: string | null }>("/v1/connectors", { method: "POST", body: JSON.stringify({ name, url }) }),
  connectConnector: (id: string) =>
    request<{ connector: Connector; authorizationUrl: string | null }>(`/v1/connectors/${id}/connect`, { method: "POST" }),
  refreshConnector: (id: string) => request<{ connector: Connector }>(`/v1/connectors/${id}/refresh`, { method: "POST" }).then((r) => r.connector),
  deleteConnector: (id: string) => request<{ ok: true }>(`/v1/connectors/${id}`, { method: "DELETE" }),
  listSkills: () => request<{ skills: Skill[] }>("/v1/skills").then((r) => r.skills),
};
