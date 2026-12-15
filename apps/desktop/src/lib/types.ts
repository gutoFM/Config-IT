export interface Agent {
  id: string;
  name: string;
  keyPrefix: string;
  createdAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
}

export interface ActivityEntry {
  id: number;
  agentId: string;
  agentName: string;
  tool: string;
  ok: boolean;
  durationMs: number;
  createdAt: number;
}

export interface ServerInfo {
  url: string;
  adminToken: string;
}

/** Chamadas de um agente numa hora cheia (hourStart em ms). */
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

export interface ActivitySummary {
  hours: HourBucket[];
  tools: ToolCount[];
}

/** Skill encontrada numa das pastas de skills dos agentes. */
export interface Skill {
  id: string;
  name: string;
  description: string;
  source: string;
  path: string;
  usesWeek: number;
  lastUsedAt: number | null;
}

/** Nota da memória compartilhada entre os agentes. */
export interface Memory {
  id: string;
  title: string;
  body: string;
  tags: string[];
  pinned: boolean;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: number;
  updatedAt: number;
  reads: number;
  readers: number;
}

export interface MemoryDraft {
  title: string;
  body: string;
  tags: string[];
  pinned?: boolean;
}

export type ConnectorStatus = "pending" | "connected" | "error";

/** Serviço externo (servidor MCP) ligado por OAuth; as ferramentas vão para todos os agentes com o prefixo `slug__`. */
export interface Connector {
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
