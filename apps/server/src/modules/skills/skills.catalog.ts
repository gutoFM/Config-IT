import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, relative } from "node:path";

/** Uma pasta com SKILL.md dentro de uma das pastas de skills dos agentes. */
export interface Skill {
  id: string;
  name: string;
  description: string;
  /** Pasta de origem, com ~ no lugar da home (ex.: ~/.claude/skills). */
  source: string;
  path: string;
}

const MAX_SKILL_BYTES = 256 * 1024;
const MAX_FILES = 200;
const SKIP_DIRS = new Set(["node_modules", ".git"]);

const isDir = (path: string): boolean => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};

const tilde = (path: string): string => {
  const home = homedir();
  return path.startsWith(home) ? `~${path.slice(home.length)}` : path;
};

/** Lê `name` e `description` do cabeçalho YAML simples do SKILL.md (linha única, aspas ou bloco `>`/`|`). */
export function parseFrontmatter(text: string): { name?: string; description?: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!match) return {};
  const lines = (match[1] as string).split(/\r?\n/);
  const out: Record<string, string> = {};
  for (let i = 0; i < lines.length; i++) {
    const field = /^(name|description):\s*(.*)$/.exec(lines[i] as string);
    if (!field) continue;
    const [, key, raw] = field as unknown as [string, string, string];
    let value = raw.trim();
    if (value === ">" || value === "|" || value === ">-" || value === "|-") {
      const block: string[] = [];
      while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1] as string)) block.push((lines[++i] as string).trim());
      value = block.join(" ");
    }
    out[key] = value.replace(/^(["'])([\s\S]*)\1$/, "$2");
  }
  return out;
}

function listFiles(root: string): string[] {
  const files: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (files.length >= MAX_FILES) return;
      if (entry.name.startsWith(".") || SKIP_DIRS.has(entry.name)) continue;
      const full = join(dir, entry.name);
      if (isDir(full)) walk(full);
      else files.push(relative(root, full));
    }
  };
  walk(root);
  return files.sort();
}

/**
 * Catálogo das skills nas pastas dos agentes. Lê o disco a cada chamada (são poucas pastas),
 * então skill nova ou apagada aparece sem reiniciar. A ordem das pastas é a prioridade
 * quando duas têm o mesmo nome.
 */
export function createSkillsCatalog(dirs: string[]) {
  const list = (): Skill[] => {
    const skills: Skill[] = [];
    for (const dir of dirs) {
      if (!existsSync(dir)) continue;
      for (const entry of readdirSync(dir).sort()) {
        const path = join(dir, entry);
        const file = join(path, "SKILL.md");
        if (entry.startsWith(".") || !isDir(path) || !existsSync(file)) continue;
        const meta = parseFrontmatter(readFileSync(file, "utf8").slice(0, 8192));
        skills.push({
          id: createHash("sha256").update(path).digest("hex").slice(0, 12),
          name: meta.name || basename(path),
          description: meta.description ?? "",
          source: tilde(dir),
          path,
        });
      }
    }
    return skills;
  };

  return {
    list,

    /** Conteúdo do SKILL.md e a lista de arquivos da skill. O nome só é comparado com o catálogo, nunca vira caminho. */
    read(name: string): { skill: Skill; content: string; files: string[] } | null {
      const skill = list().find((s) => s.name === name);
      if (!skill) return null;
      const content = readFileSync(join(skill.path, "SKILL.md"), "utf8").slice(0, MAX_SKILL_BYTES);
      return { skill, content, files: listFiles(skill.path) };
    },
  };
}

export type SkillsCatalog = ReturnType<typeof createSkillsCatalog>;
