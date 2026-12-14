import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

const envSchema = z.object({
  CONFIGIT_PORT: z.coerce.number().int().min(1).max(65535).default(4319),
  CONFIGIT_DATA_DIR: z.string().min(1).default(join(homedir(), ".configit")),
  CONFIGIT_ADMIN_TOKEN: z.string().min(32, "CONFIGIT_ADMIN_TOKEN precisa de pelo menos 32 caracteres"),
});

export interface AppConfig {
  port: number;
  dataDir: string;
  dbPath: string;
  adminToken: string;
}

export function loadConfig(source: Record<string, string | undefined> = process.env): AppConfig {
  const env = envSchema.parse(source);
  mkdirSync(env.CONFIGIT_DATA_DIR, { recursive: true });
  return {
    port: env.CONFIGIT_PORT,
    dataDir: env.CONFIGIT_DATA_DIR,
    dbPath: join(env.CONFIGIT_DATA_DIR, "configit.db"),
    adminToken: env.CONFIGIT_ADMIN_TOKEN,
  };
}
