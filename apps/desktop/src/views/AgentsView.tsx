import { type FormEvent, type JSX, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Button from "../components/Button";
import Collapse from "../components/Collapse";
import ContextMenu from "../components/ContextMenu";
import CopyBlock from "../components/CopyBlock";
import HourBars from "../components/HourBars";
import { AlertaIcon, ChaveIcon, FecharIcon, InfoIcon, RemoverIcon } from "../components/icons/src";
import EmptyAgents from "../components/illustrations/EmptyAgents";
import PowerStrip, { type Light, stripGeometry } from "../components/PowerStrip";
import { callsByHour, errorsToday, startOfToday, topTools } from "../lib/activity";
import { api } from "../lib/api";
import { friendlyError } from "../lib/errors";
import { timeAgo } from "../lib/format";
import type { ActivitySummary, Agent } from "../lib/types";

const REFRESH_MS = 5000;
const LIVE_WINDOW_MS = 5 * 60_000;
const AXIS = ["00h", "06h", "12h", "18h", "23h"];

type Panel = { kind: "agent"; id: string } | { kind: "create" } | { kind: "key"; id: string; name: string; key: string };

interface Props {
  serverUrl: string;
}

function lightFor(agent: Agent, summary: ActivitySummary | null): Light {
  const recent = agent.lastUsedAt !== null && Date.now() - agent.lastUsedAt < LIVE_WINDOW_MS;
  const currentHour = new Date().setMinutes(0, 0, 0);
  const failedNow = (summary?.hours ?? []).some((b) => b.agentId === agent.id && b.hourStart >= currentHour && b.errors > 0);
  if (recent && failedNow) return "err";
  return recent ? "on" : "idle";
}

export default function AgentsView({ serverUrl }: Props): JSX.Element {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [summary, setSummary] = useState<ActivitySummary | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Agente esperando a confirmação para desligar (o app desktop não tem window.confirm).
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  const load = useCallback(async (): Promise<void> => {
    try {
      const [list, stats] = await Promise.all([api.listAgents(), api.activitySummary(startOfToday())]);
      setAgents(list);
      setSummary(stats);
    } catch (err) {
      console.error("[AgentsView.load]", err);
      setError(friendlyError(err));
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const plugged = useMemo(() => agents.filter((a) => a.revokedAt === null), [agents]);
  const unplugged = agents.length - plugged.length;
  const lights = useMemo(
    () => Object.fromEntries(plugged.map((a) => [a.id, lightFor(a, summary)])) as Record<string, Light>,
    [plugged, summary],
  );

  // Painel padrão: o primeiro agente ligado, ou o formulário quando não há nenhum.
  const current: Panel =
    panel && (panel.kind !== "agent" || plugged.some((a) => a.id === panel.id))
      ? panel
      : plugged[0]
        ? { kind: "agent", id: plugged[0].id }
        : { kind: "create" };
  const selectedId = current.kind === "create" ? null : current.id;
  const selected = plugged.find((a) => a.id === selectedId) ?? null;

  const { width, xs } = stripGeometry(plugged.length);
  const selectedIndex = plugged.findIndex((a) => a.id === selectedId);
  const portLeft = selectedIndex >= 0 ? `${(xs[selectedIndex] / width) * 100}%` : null;

  const create = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { agent, key } = await api.createAgent(name);
      setPanel({ kind: "key", id: agent.id, name: agent.name, key });
      setName("");
      await load();
    } catch (err) {
      console.error("[AgentsView.create]", err);
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  // Ao abrir a confirmação, o foco vai para "Desligar agora" (Esc ou Cancelar desfazem).
  useEffect(() => {
    if (confirmingId) confirmRef.current?.focus();
  }, [confirmingId]);

  const unplug = async (agent: Agent): Promise<void> => {
    try {
      await api.revokeAgent(agent.id);
      setConfirmingId(null);
      setPanel(null);
      await load();
    } catch (err) {
      console.error("[AgentsView.unplug]", err);
      setError(friendlyError(err));
    }
  };

  const mcpUrl = `${serverUrl}/mcp`;
  const hours = callsByHour(summary, selectedId ?? undefined);
  const callsToday = hours.reduce((sum, n) => sum + n, 0);
  const tools = selectedId ? topTools(summary, selectedId) : [];
  const failures = selectedId ? errorsToday(summary, selectedId) : 0;

  return (
    <div className="flex min-h-full flex-col">
      <header>
        <h1 className="text-[22px] font-medium tracking-tight">Agentes</h1>
        <p className="mt-1 text-[13px] text-muted">
          {plugged.length} de {xs.length} tomadas em uso. {plugged.length > 0 ? "Clique num plugue para ver o agente." : "Ligue o primeiro agente numa tomada livre."}
        </p>
      </header>

      <Collapse open={error !== null}>
        <p className="mt-4 flex items-center gap-2 rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          <AlertaIcon size={16} className="shrink-0" />
          {error}
        </p>
      </Collapse>

      <div className="mt-5">
        <PowerStrip
          agents={plugged}
          selectedId={selectedId}
          lights={lights}
          adding={current.kind === "create"}
          onSelect={(id) => setPanel({ kind: "agent", id })}
          onAdd={() => setPanel({ kind: "create" })}
          onMenu={(id, x, y) => setMenu({ id, x, y })}
        />
        {menu && (
          <ContextMenu
            x={menu.x}
            y={menu.y}
            onClose={() => setMenu(null)}
            items={[
              { label: "Ver detalhes", icon: <InfoIcon size={15} />, onSelect: () => setPanel({ kind: "agent", id: menu.id }) },
              {
                label: "Desligar",
                icon: <RemoverIcon size={15} />,
                danger: true,
                onSelect: () => {
                  setPanel({ kind: "agent", id: menu.id });
                  setConfirmingId(menu.id);
                },
              },
            ]}
          />
        )}
      </div>

      <section className={`relative flex-1 rounded-card border bg-surface p-5 ${portLeft ? "border-ink/20" : "border-line"}`}>
        {portLeft && (
          <span
            aria-hidden="true"
            className="absolute -top-[6px] h-2.5 w-[18px] -translate-x-1/2 rounded-[4px] border border-ink/20 bg-surface-3 transition-[left] duration-500 ease-(--ease-fluid)"
            style={{ left: portLeft }}
          />
        )}

        {/* Troca de conteúdo (outro agente, criar, chave nova) entra com fluidez. */}
        <div key={current.kind === "create" ? "create" : `${current.kind}-${selectedId}`} className="h-full animate-enter">
        {current.kind === "create" && (
          <div className="flex items-center gap-8">
            {plugged.length === 0 && <EmptyAgents className="w-44 shrink-0 text-muted" />}
            <form onSubmit={create} className="flex-1">
              <h2 className="text-[17px] font-medium">Ligar um agente</h2>
              <p className="mt-1 max-w-[52ch] text-[13px] text-muted">
                Dê um nome (Claude Code, Codex, Cursor...). Ele ganha a própria chave, e desligar um não afeta os outros.
              </p>
              <div className="mt-4 flex gap-2">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nome do agente"
                  maxLength={60}
                  autoFocus
                  className="h-9 flex-1 rounded-control border border-line-2 bg-bg px-3 text-sm placeholder:text-faint"
                />
                <Button type="submit" variant="primary" disabled={busy || !name.trim()}>
                  <ChaveIcon size={16} />
                  Criar chave
                </Button>
                {plugged.length > 0 && (
                  <Button onClick={() => setPanel(null)}>
                    <FecharIcon size={16} />
                    Cancelar
                  </Button>
                )}
              </div>
            </form>
          </div>
        )}

        {current.kind === "key" && (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-[17px] font-medium">Chave de {current.name}</h2>
                <p className="mt-0.5 text-[13px] text-muted">Ela aparece só agora. Copie antes de fechar.</p>
              </div>
              <Button onClick={() => setPanel({ kind: "agent", id: current.id })}>
                <FecharIcon size={16} />
                Fechar
              </Button>
            </div>
            <CopyBlock label="Chave" value={current.key} />
            <CopyBlock
              label="Claude Code (terminal)"
              value={`claude mcp add --scope user --transport http configit ${mcpUrl} --header "Authorization: Bearer ${current.key}"`}
            />
            <CopyBlock
              label="Cursor e outros (JSON)"
              value={JSON.stringify({ mcpServers: { configit: { url: mcpUrl, headers: { Authorization: `Bearer ${current.key}` } } } }, null, 2)}
            />
          </div>
        )}

        {current.kind === "agent" && selected && (
          <div className="grid h-full grid-cols-[1.25fr_1fr] gap-8">
            <div className="flex flex-col">
              <div className="flex items-baseline gap-3">
                <h2 className="text-[17px] font-medium">{selected.name}</h2>
                <code className="font-mono text-xs text-muted">{selected.keyPrefix}...</code>
                <span className="ml-auto flex items-center gap-2 text-xs text-muted">
                  <i className={`size-[7px] rounded-full ${lights[selected.id] === "on" ? "bg-ok" : lights[selected.id] === "err" ? "bg-danger" : "bg-faint"}`} />
                  {selected.lastUsedAt ? `chamou ${timeAgo(selected.lastUsedAt)}` : "ainda não chamou"}
                </span>
              </div>
              <p className="mt-4 text-xs text-muted">
                Chamadas hoje <b className="ml-1.5 text-sm font-medium text-ink">{callsToday}</b>
                {failures > 0 && <span className="ml-3 text-danger">{failures} com erro</span>}
              </p>
              <HourBars values={hours} nowIndex={new Date().getHours()} className="mt-auto h-[120px] pt-4" label={`Chamadas de ${selected.name} por hora, hoje`} />
              <div className="mt-1.5 flex justify-between font-mono text-[10px] text-faint">
                {AXIS.map((label) => (
                  <span key={label}>{label}</span>
                ))}
              </div>
            </div>

            <div className="flex flex-col">
              <p className="text-xs text-muted">Mais usadas hoje</p>
              {tools.length === 0 ? (
                <p className="mt-2 text-[13px] text-muted">Nenhuma chamada hoje.</p>
              ) : (
                <ul className="mt-2 font-mono text-xs">
                  {tools.map((t) => (
                    <li key={t.tool} className="flex justify-between border-b border-line py-[7px] text-muted">
                      <span>{t.tool}</span>
                      <b className="font-normal text-ink">{t.calls}</b>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-4 text-xs leading-relaxed text-muted">
                A chave aparece só na criação. Se este agente perdeu a dele, desligue e ligue de novo numa tomada livre.
              </p>
              {/* O botão recolhe e a confirmação abre no mesmo lugar, sem salto. */}
              <div className="mt-auto pt-4">
                <Collapse open={confirmingId !== selected.id}>
                  <Button variant="danger" onClick={() => setConfirmingId(selected.id)}>
                    <RemoverIcon size={16} />
                    Desligar
                  </Button>
                </Collapse>
                <Collapse open={confirmingId === selected.id}>
                  <div className="rounded-control border border-danger/40 bg-danger/10 p-3" role="alertdialog" aria-label={`Desligar ${selected.name}`}>
                    <p className="text-[13px] text-ink">Desligar {selected.name}? A chave para de funcionar na hora.</p>
                    <div className="mt-3 flex gap-2">
                      <Button ref={confirmRef} variant="danger" onClick={() => unplug(selected)}>
                        <RemoverIcon size={16} />
                        Desligar agora
                      </Button>
                      <Button onClick={() => setConfirmingId(null)}>Cancelar</Button>
                    </div>
                  </div>
                </Collapse>
              </div>
            </div>
          </div>
        )}
        </div>
      </section>

      {unplugged > 0 && (
        <p className="mt-3 font-mono text-[11px] text-muted">
          {unplugged} {unplugged === 1 ? "chave desligada" : "chaves desligadas"}
        </p>
      )}
    </div>
  );
}
