import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { type JSX, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Button from "../components/Button";
import Collapse from "../components/Collapse";
import { AlertaIcon, BuscarIcon, ExternoIcon } from "../components/icons/src";
import Tape from "../components/Tape";
import { api } from "../lib/api";
import { friendlyError } from "../lib/errors";
import { type SkillFilter, filterSkills, groupBySource, sourceLabel } from "../lib/skills";
import { timeAgo } from "../lib/format";
import type { Skill } from "../lib/types";

const REFRESH_MS = 10_000;

const FILTERS: { id: SkillFilter; label: string }[] = [
  { id: "all", label: "todas" },
  { id: "popular", label: "mais usadas" },
  { id: "idle", label: "sem uso há 30 dias" },
];

/** Etiqueta pendurada no trilho: nome, barra de uso da semana e o número. */
function SkillTag({ skill, max, index, selected, onSelect }: { skill: Skill; max: number; index: number; selected: boolean; onSelect: () => void }): JSX.Element {
  const idle = skill.usesWeek === 0;
  return (
    <button
      type="button"
      data-tag
      aria-pressed={selected}
      onClick={onSelect}
      style={{ rotate: `${index % 2 ? 0.7 : -0.8}deg` }}
      className={`relative grid translate-y-2.5 grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1.5 px-2.5 pt-2.5 pb-2 text-left opacity-0 transition-[opacity,translate] duration-300 [clip-path:polygon(9px_0,calc(100%-9px)_0,100%_9px,100%_100%,0_100%,0_9px)] data-[in]:translate-y-0 data-[in]:opacity-100 motion-reduce:translate-y-0 motion-reduce:opacity-100 motion-reduce:transition-none ${
        selected ? "bg-surface-3 outline outline-[1.5px] -outline-offset-[1.5px] outline-accent" : "bg-surface-2 hover:bg-surface-3"
      }`}
    >
      <i aria-hidden="true" className="absolute top-[3px] left-1/2 size-[5px] -translate-x-1/2 rounded-full bg-surface" />
      <span className={`col-span-2 truncate font-mono text-[11.5px] ${selected ? "text-ink" : idle ? "text-faint" : "text-muted"}`}>{skill.name}</span>
      <span className="h-[3px] overflow-hidden rounded-sm bg-plug">
        <b className={`block h-full ${selected ? "bg-accent" : "bg-faint"}`} style={{ width: `${max ? (skill.usesWeek / max) * 100 : 0}%` }} />
      </span>
      <span className="font-mono text-[10px] text-muted">{idle ? "sem uso" : skill.usesWeek}</span>
    </button>
  );
}

export default function SkillsView(): JSX.Element {
  const [skills, setSkills] = useState<Skill[] | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SkillFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  // Bordas do painel que ainda escondem conteúdo: só elas ganham o esmaecido.
  const [edges, setEdges] = useState({ top: false, bottom: false });
  const measureEdges = useCallback((): void => {
    const board = boardRef.current;
    if (!board) return;
    const top = board.scrollTop > 2;
    const bottom = board.scrollTop + board.clientHeight < board.scrollHeight - 2;
    setEdges((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
  }, []);

  const load = useCallback(async (): Promise<void> => {
    try {
      setSkills(await api.listSkills());
      setError(null);
    } catch (err) {
      console.error("[SkillsView.load]", err);
      setError(friendlyError(err));
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const visible = useMemo(() => filterSkills(skills ?? [], query, filter), [skills, query, filter]);
  const groups = useMemo(() => groupBySource(visible), [visible]);
  const max = Math.max(0, ...visible.map((s) => s.usesWeek));
  const selected = visible.find((s) => s.id === selectedId) ?? visible[0] ?? null;
  const twins = selected ? (skills ?? []).filter((s) => s.name === selected.name && s.id !== selected.id) : [];
  const sources = new Set((skills ?? []).map((s) => s.source)).size;

  // Etiquetas surgem (sobem e acendem) ao entrar na parte visível do painel.
  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.target.toggleAttribute("data-in", e.isIntersecting)),
      { root: board, rootMargin: "0px 0px -36px 0px" },
    );
    board.querySelectorAll("[data-tag]").forEach((tag) => observer.observe(tag));
    const resize = new ResizeObserver(measureEdges);
    resize.observe(board);
    measureEdges();
    return () => {
      observer.disconnect();
      resize.disconnect();
    };
  }, [groups, measureEdges]);

  const fade = `linear-gradient(${edges.top ? "transparent" : "#000"}, #000 24px, #000 calc(100% - 64px), ${edges.bottom ? "transparent" : "#000"})`;

  const openFolder = async (skill: Skill): Promise<void> => {
    try {
      await revealItemInDir(`${skill.path}/SKILL.md`);
    } catch (err) {
      console.error("[SkillsView.openFolder]", err);
      setError(friendlyError(err));
    }
  };

  return (
    <div className="flex h-full flex-col">
      <header>
        <h1 className="text-[22px] font-medium tracking-tight">Skills</h1>
        <p className="mt-1 text-[13px] text-muted">
          {skills === null
            ? "Lendo as pastas dos agentes..."
            : `${skills.length} skills em ${sources} ${sources === 1 ? "pasta" : "pastas"}, para todos os agentes ligados.`}
        </p>
      </header>

      <Collapse open={error !== null}>
        <p className="mt-4 flex items-center gap-2 rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          <AlertaIcon size={16} className="shrink-0" />
          {error}
        </p>
      </Collapse>

      <div className="mt-5 flex items-center gap-4">
        <label className="flex h-[34px] flex-1 items-center gap-2 rounded-control border border-line-2 bg-bg px-3 text-faint focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
          <BuscarIcon size={15} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Procurar skill pelo nome ou descrição"
            aria-label="Procurar skill"
            className="flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-faint"
          />
        </label>
        <div className="flex gap-2" role="group" aria-label="Filtrar skills">
          {FILTERS.map((f, i) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              <Tape ghost={filter !== f.id} tilt={i % 2 ? 2 : -2}>
                {f.label}
              </Tape>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid min-h-0 flex-1 grid-cols-[1fr_280px] gap-3.5">
        <div
          ref={boardRef}
          onScroll={measureEdges}
          style={{ maskImage: fade, WebkitMaskImage: fade }}
          className="flex min-h-0 flex-col gap-[18px] overflow-y-auto rounded-card border-[1.5px] border-line-2 bg-surface bg-[radial-gradient(circle,var(--color-line-2)_1.5px,transparent_2px)] bg-size-[20px_20px] bg-local px-4 pt-3.5 pb-10 [scrollbar-width:none]"
        >
          {skills !== null && visible.length === 0 && (
            <p className="py-8 text-center text-[13px] text-muted">
              {skills.length === 0
                ? "Nenhuma skill nas pastas dos agentes (~/.claude/skills, ~/.agents/skills, ~/.codex/skills, ~/.cursor/skills)."
                : "Nenhuma skill com esse filtro."}
            </p>
          )}
          {groups.map(([source, items]) => (
            <section key={source} aria-label={source}>
              <header className="sticky -top-3.5 z-10 -mx-4 flex items-baseline gap-2 bg-surface px-4 pt-3 pb-2">
                <span className="font-mono text-[11.5px] text-ink">{source}</span>
                <span className="text-[11.5px] text-muted">{sourceLabel(source)}</span>
                <span className="font-mono text-[11px] text-muted">{items.length}</span>
              </header>
              <div className="h-[5px] rounded-sm border border-line-2 bg-wire" aria-hidden="true" />
              <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-2.5 gap-y-3 pt-2.5">
                {items.map((skill, i) => (
                  <SkillTag key={skill.id} skill={skill} max={max} index={i} selected={skill.id === selected?.id} onSelect={() => setSelectedId(skill.id)} />
                ))}
              </div>
            </section>
          ))}
        </div>

        <aside className="flex min-h-0 flex-col rounded-card border border-ink/20 bg-surface p-5 transition-colors duration-300">
          {selected ? (
            <div key={selected.id} className="flex min-h-0 flex-1 animate-enter flex-col">
              <p className="font-mono text-[17px]">{selected.name}</p>
              <p className="mt-2 line-clamp-[8] overflow-hidden text-[13px] leading-relaxed text-muted">{selected.description || "Sem descrição no SKILL.md."}</p>
              <p className="mt-3 truncate rounded-control border border-line bg-bg px-2.5 py-2 font-mono text-[11.5px] text-muted" title={selected.path}>
                {selected.source}/{selected.path.split("/").pop()}
              </p>
              {twins.length > 0 && (
                <p className="mt-2 text-xs text-muted">
                  Também em {twins.map((t) => t.source).join(", ")}. O agente recebe a primeira da lista.
                </p>
              )}
              <p className="mt-4 text-xs leading-relaxed text-muted">Disponível para todos os agentes ligados, pelas ferramentas skills_listar e skill_ler.</p>
              <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                <span className="font-mono text-[11px] text-muted">
                  {selected.usesWeek > 0 ? `${selected.usesWeek} usos esta semana` : selected.lastUsedAt ? `último uso ${timeAgo(selected.lastUsedAt)}` : "nunca usada"}
                </span>
                <Button onClick={() => openFolder(selected)}>
                  <ExternoIcon size={15} />
                  Abrir pasta
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-[13px] text-muted">Escolha uma skill para ver os detalhes.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
