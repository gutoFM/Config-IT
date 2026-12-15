import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

const envSchema = z.object({
  CONFIGIT_PORT: z.coerce.number().int().min(1).max(65535).default(4319),
  CONFIGIT_DATA_DIR: z.string().min(1).default(join(homedir(), ".configit")),
  CONFIGIT_ADMIN_TOKEN: z.string().min(32, "CONFIGIT_ADMIN_TOKEN precisa de pelo menos 32 caracteres"),
  /** Pastas de skills separadas por vírgula. Sem valor, usa as pastas conhecidas dos agentes. */
  CONFIGIT_SKILL_DIRS: z.string().optional(),
});

/** Pastas de skills dos agentes, em ordem de prioridade quando dois nomes se repetem. */
const DEFAULT_SKILL_DIRS = [".claude/skills", ".agents/skills", ".codex/skills", ".cursor/skills"];

export interface AppConfig {
  port: number;
  dataDir: string;
  dbPath: string;
  adminToken: string;
  skillDirs: string[];
}

export function loadConfig(source: Record<string, string | undefined> = process.env): AppConfig {
  const env = envSchema.parse(source);
  mkdirSync(env.CONFIGIT_DATA_DIR, { recursive: true, mode: 0o700 });
  return {
    port: env.CONFIGIT_PORT,
    dataDir: env.CONFIGIT_DATA_DIR,
    dbPath: join(env.CONFIGIT_DATA_DIR, "configit.db"),
    adminToken: env.CONFIGIT_ADMIN_TOKEN,
    skillDirs: env.CONFIGIT_SKILL_DIRS
      ? env.CONFIGIT_SKILL_DIRS.split(",").map((d) => d.trim()).filter(Boolean)
      : DEFAULT_SKILL_DIRS.map((d) => join(homedir(), d)),
  };
}
