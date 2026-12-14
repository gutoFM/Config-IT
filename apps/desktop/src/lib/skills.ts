import type { Skill } from "./types";

const DAY_MS = 24 * 3_600_000;

export type SkillFilter = "all" | "popular" | "idle";

/** Nome amigável de cada pasta conhecida de skills. */
const SOURCE_LABEL: Record<string, string> = {
  ".claude/skills": "Claude Code",
  ".agents/skills": "compartilhadas",
  ".codex/skills": "Codex",
  ".cursor/skills": "Cursor",
};

export function sourceLabel(source: string): string {
  const key = Object.keys(SOURCE_LABEL).find((k) => source.endsWith(k));
  return key ? (SOURCE_LABEL[key] as string) : "pasta própria";
}

const fold = (text: string): string => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Aplica busca (nome e descrição, sem acento) e filtro; "mais usadas" também ordena por uso. */
export function filterSkills(skills: Skill[], query: string, filter: SkillFilter, now = Date.now()): Skill[] {
  const q = fold(query.trim());
  let list = q ? skills.filter((s) => fold(`${s.name} ${s.description}`).includes(q)) : skills;
  if (filter === "popular") list = list.filter((s) => s.usesWeek > 0).sort((a, b) => b.usesWeek - a.usesWeek);
  if (filter === "idle") list = list.filter((s) => s.lastUsedAt === null || now - s.lastUsedAt > 30 * DAY_MS);
  return list;
}

/** Agrupa por pasta de origem, mantendo a ordem em que as pastas aparecem. */
export function groupBySource(skills: Skill[]): [string, Skill[]][] {
  const groups = new Map<string, Skill[]>();
  for (const skill of skills) groups.set(skill.source, [...(groups.get(skill.source) ?? []), skill]);
  return [...groups.entries()];
}
