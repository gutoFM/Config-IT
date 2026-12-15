import { type FormEvent, type JSX, useCallback, useEffect, useRef, useState } from "react";
import Button from "../components/Button";
import Collapse from "../components/Collapse";
import { AdicionarIcon, AlertaIcon, BuscarIcon, EditarIcon, RemoverIcon } from "../components/icons/src";
import Tape from "../components/Tape";
import { api } from "../lib/api";
import { friendlyError } from "../lib/errors";
import { timeAgo } from "../lib/format";
import type { Memory } from "../lib/types";

const REFRESH_MS = 5000;
const LINE = "32px"; // altura da pauta: título e texto caem nas linhas
// Linhas em 34 px + 32n: o texto começa em 40 px (padding) e cada linha de 32 px apoia numa linha da pauta.
const RULE_OFFSET = "0 3px";

type Mode = { kind: "read" } | { kind: "edit"; id: string | null };

interface Draft {
  title: string;
  body: string;
  tags: string;
}

const author = (name: string | null): string => name ?? "você";
const toTags = (text: string): string[] => [...new Set(text.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))];

export default function MemoryView(): JSX.Element {
  const [memories, setMemories] = useState<Memory[] | null>(null);
  const [tags, setTags] = useState<{ tag: string; notes: number }[]>([]);
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>({ kind: "read" });
  const [draft, setDraft] = useState<Draft>({ title: "", body: "", tags: "" });
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async (): Promise<void> => {
    try {
      const res = await api.listMemories(query, tag);
      setMemories(res.memories);
      setTags(res.tags);
      setError(null);
    } catch (err) {
      console.error("[MemoryView.load]", err);
      setError(friendlyError(err));
    }
  }, [query, tag]);

  useEffect(() => {
    const first = setTimeout(load, 150); // espera a digitação da busca assentar
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load]);

  const selected = memories?.find((m) => m.id === selectedId) ?? memories?.[0] ?? null;
  const editing = mode.kind === "edit";

  useEffect(() => {
    if (editing) titleRef.current?.focus();
  }, [editing]);

  const select = (id: string): void => {
    setSelectedId(id);
    setMode({ kind: "read" });
    setConfirming(false);
  };

  const startEdit = (memory: Memory | null): void => {
    setDraft(memory ? { title: memory.title, body: memory.body, tags: memory.tags.join(", ") } : { title: "", body: "", tags: tag ?? "" });
    setConfirming(false);
    setMode({ kind: "edit", id: memory?.id ?? null });
  };

  const run = async (label: string, action: () => Promise<void>): Promise<void> => {
    setBusy(true);
    try {
      await action();
      setError(null);
    } catch (err) {
      console.error(`[MemoryView.${label}]`, err);
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const save = (event: FormEvent): Promise<void> => {
    event.preventDefault();
    return run("save", async () => {
      const payload = { title: draft.title, body: draft.body, tags: toTags(draft.tags) };
      const memory = mode.kind === "edit" && mode.id ? await api.updateMemory(mode.id, payload) : await api.createMemory(payload);
      setSelectedId(memory.id);
      setMode({ kind: "read" });
      await load();
    });
  };

  const togglePin = (memory: Memory): Promise<void> =>
    run("pin", async () => {
      await api.updateMemory(memory.id, { pinned: !memory.pinned });
      await load();
    });

  const remove = (memory: Memory): Promise<void> =>
    run("remove", async () => {
      await api.deleteMemory(memory.id);
      setConfirming(false);
      setSelectedId(null);
      await load();
    });

  const pageKey = editing ? `edit-${mode.id ?? "nova"}` : (selected?.id ?? "vazia");

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-start justify-between gap-6">
        <div>
          <h1 className="text-[22px] font-medium tracking-tight">Memória</h1>
          <p className="mt-1 text-[13px] text-muted">O que um agente anota aqui, os outros também leem.</p>
        </div>
        <label className="flex h-[34px] w-[260px] items-center gap-2 rounded-control border border-line-2 bg-bg px-3 text-faint focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
          <BuscarIcon size={15} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar nas notas"
            aria-label="Buscar nas notas"
            className="flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-faint"
          />
        </label>
      </header>

      <Collapse open={error !== null}>
        <p className="mt-4 flex items-center gap-2 rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          <AlertaIcon size={16} className="shrink-0" />
          {error}
        </p>
      </Collapse>

      <div className="relative mt-6 mr-8 grid min-h-0 flex-1 grid-cols-[270px_1fr] rounded-card border border-line-2">
        {/* Índice do caderno */}
        <nav aria-label="Notas" className="flex min-h-0 flex-col rounded-l-card border-r border-line-2 bg-surface">
          <div className="p-2 pb-1">
            <button
              type="button"
              onClick={() => startEdit(null)}
              className="flex w-full items-center gap-2 rounded-control px-3 py-2.5 text-[13px] text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-ink active:scale-[0.98]"
            >
              <AdicionarIcon size={15} />
              Nova nota
            </button>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-2 [scrollbar-width:none]">
            {memories?.map((m, i) => (
              <li key={m.id} className="animate-enter" style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }}>
                <button
                  type="button"
                  aria-current={!editing && m.id === selected?.id ? "true" : undefined}
                  onClick={() => select(m.id)}
                  className={`relative flex w-full flex-col gap-[3px] rounded-control px-3 py-[11px] text-left transition-colors duration-200 ${
                    !editing && m.id === selected?.id ? "bg-surface-2 text-ink" : "text-muted hover:bg-surface-2/60"
                  }`}
                >
                  {m.pinned && <i aria-label="fixada" className="absolute top-0 right-3 h-3.5 w-2 bg-accent [clip-path:polygon(0_0,100%_0,100%_100%,50%_74%,0_100%)]" />}
                  <b className="truncate pr-4 text-[13.5px] font-medium">{m.title}</b>
                  <span className="font-mono text-[11px] text-muted">
                    {author(m.updatedBy)}, {timeAgo(m.updatedAt)}
                  </span>
                </button>
              </li>
            ))}
            {memories?.length === 0 && (
              <li className="px-3 py-3 text-[12.5px] leading-relaxed text-muted">{query || tag ? "Nenhuma nota com esse filtro." : "Caderno vazio."}</li>
            )}
          </ul>
        </nav>

        {/* Página pautada, com a margem vermelha e o marcador creme das fixadas */}
        <article
          className="relative flex min-h-0 flex-col rounded-r-card bg-surface-2 bg-[repeating-linear-gradient(to_bottom,transparent_0_31px,var(--color-line)_31px_32px)] bg-local px-11 pt-10 pb-5 before:absolute before:inset-y-0 before:left-7 before:w-px before:bg-danger/20"
          style={{ backgroundPosition: RULE_OFFSET }}
        >
          {/* Abas: etiquetas como fitas na borda do caderno; clicar filtra o índice */}
          {tags.length > 0 && (
            <div className="absolute top-14 -right-8 z-10 flex flex-col gap-3" role="group" aria-label="Filtrar por etiqueta">
              {tags.slice(0, 8).map((t) => (
                <button key={t.tag} type="button" aria-pressed={tag === t.tag} onClick={() => setTag(tag === t.tag ? null : t.tag)} className="transition-[translate] duration-200 hover:translate-x-0.5">
                  <Tape ghost={tag !== t.tag} tilt={0} className={`rounded-r-[3px] px-2.5 py-[7px] ${tag === t.tag ? "" : "bg-surface-2"}`}>
                    {t.tag}
                  </Tape>
                </button>
              ))}
            </div>
          )}

          <div key={pageKey} className="flex min-h-0 flex-1 animate-enter flex-col">
            {editing ? (
              <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
                <input
                  ref={titleRef}
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  placeholder="Título da nota"
                  aria-label="Título"
                  maxLength={200}
                  className="bg-transparent text-xl font-medium outline-none placeholder:text-faint"
                  style={{ lineHeight: LINE }}
                />
                <textarea
                  value={draft.body}
                  onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                  placeholder="O que os agentes devem lembrar"
                  aria-label="Texto"
                  maxLength={50_000}
                  className="mt-0 min-h-0 flex-1 resize-none bg-transparent text-sm text-ink/85 outline-none placeholder:text-faint"
                  style={{ lineHeight: LINE }}
                />
                <div className="flex items-center gap-2 pt-3">
                  <input
                    value={draft.tags}
                    onChange={(e) => setDraft({ ...draft, tags: e.target.value })}
                    placeholder="etiquetas, separadas por vírgula"
                    aria-label="Etiquetas"
                    className="h-9 flex-1 rounded-control border border-line-2 bg-bg px-3 font-mono text-xs placeholder:text-faint"
                  />
                  <Button type="submit" variant="primary" disabled={busy || !draft.title.trim()}>
                    Salvar
                  </Button>
                  <Button onClick={() => setMode({ kind: "read" })}>Cancelar</Button>
                </div>
              </form>
            ) : selected ? (
              <>
                {selected.pinned && (
                  <span aria-hidden="true" className="absolute -top-px right-36 h-[30px] w-4 animate-tape bg-accent [clip-path:polygon(0_0,100%_0,100%_100%,50%_76%,0_100%)]" />
                )}
                <h2 className="text-xl font-medium" style={{ lineHeight: LINE }}>
                  {selected.title}
                </h2>
                <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none]">
                  <p className="max-w-[60ch] text-sm whitespace-pre-wrap text-ink/85 select-text" style={{ lineHeight: LINE }}>
                    {selected.body || "Sem texto."}
                  </p>
                </div>
                <Collapse open={confirming}>
                  <div className="mt-3 flex items-center gap-3 rounded-control border border-danger/40 bg-danger/10 p-3" role="alertdialog" aria-label={`Apagar ${selected.title}`}>
                    <p className="flex-1 text-[13px]">Apagar esta nota? Os agentes deixam de encontrá-la.</p>
                    <Button variant="danger" onClick={() => remove(selected)} disabled={busy}>
                      Apagar agora
                    </Button>
                    <Button onClick={() => setConfirming(false)}>Cancelar</Button>
                  </div>
                </Collapse>
                <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-3 font-mono text-[11px] text-muted">
                  <span>
                    escrita por {author(selected.createdBy)} {timeAgo(selected.createdAt)}
                    {selected.updatedAt > selected.createdAt + 1000 && `, editada por ${author(selected.updatedBy)} ${timeAgo(selected.updatedAt)}`}
                  </span>
                  <span>
                    {selected.reads === 0
                      ? "nenhum agente leu ainda"
                      : `lida ${selected.reads} ${selected.reads === 1 ? "vez" : "vezes"} por ${selected.readers} ${selected.readers === 1 ? "agente" : "agentes"}`}
                  </span>
                  <span className="ml-auto flex gap-2 font-sans">
                    <Button onClick={() => togglePin(selected)} disabled={busy}>
                      {selected.pinned ? "Desafixar" : "Fixar"}
                    </Button>
                    <Button onClick={() => startEdit(selected)}>
                      <EditarIcon size={15} />
                      Editar
                    </Button>
                    <Button variant="danger" onClick={() => setConfirming(true)} aria-label="Apagar nota">
                      <RemoverIcon size={15} />
                    </Button>
                  </span>
                </footer>
              </>
            ) : (
              memories !== null && (
                <div className="max-w-[46ch]">
                  <h2 className="text-xl font-medium" style={{ lineHeight: LINE }}>
                    Caderno em branco
                  </h2>
                  <p className="text-sm text-ink/85" style={{ lineHeight: LINE }}>
                    Peça a um agente para guardar algo ("guarde na memória do configit que...") ou escreva a primeira nota. Todos os agentes ligados passam a ler.
                  </p>
                  <Button className="mt-4" variant="primary" onClick={() => startEdit(null)}>
                    <AdicionarIcon size={15} />
                    Nova nota
                  </Button>
                </div>
              )
            )}
          </div>
        </article>
      </div>
    </div>
  );
}
