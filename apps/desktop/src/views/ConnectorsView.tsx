import { openUrl } from "@tauri-apps/plugin-opener";
import { type FormEvent, type JSX, useCallback, useEffect, useState } from "react";
import Button from "../components/Button";
import Collapse from "../components/Collapse";
import { AdicionarIcon, AlertaIcon, AtualizarIcon, ExternoIcon, RemoverIcon } from "../components/icons/src";
import Tape from "../components/Tape";
import { api } from "../lib/api";
import { friendlyError } from "../lib/errors";
import { timeAgo } from "../lib/format";
import type { Connector } from "../lib/types";

const REFRESH_MS = 3000;

/** Atalhos de servidores MCP remotos conhecidos (Streamable HTTP com OAuth). Qualquer outro entra pelo endereço. */
const SUGGESTIONS = [
  { name: "Linear", url: "https://mcp.linear.app/mcp" },
  { name: "Notion", url: "https://mcp.notion.com/mcp" },
  { name: "Sentry", url: "https://mcp.sentry.dev/mcp" },
];

const LED: Record<Connector["status"], string> = { connected: "bg-ok", pending: "bg-faint animate-pulse", error: "bg-danger" };

/** Espelho de tomada na parede: fita com o nome, a tomada (com plugue quando ligado) e a luz de estado. */
function Plate({ connector, index, selected, onSelect }: { connector: Connector; index: number; selected: boolean; onSelect: () => void }): JSX.Element {
  const plugged = connector.status === "connected";
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={`relative flex animate-enter flex-col items-center rounded-[18px] border bg-surface px-4 pt-4 pb-3.5 transition-[border-color,translate] duration-300 ease-(--ease-fluid) hover:-translate-y-0.5 ${
        selected ? "border-ink/30" : "border-line-2"
      }`}
      style={{ animationDelay: `${index * 40}ms` }}
    >
      <Tape tilt={index % 2 ? 2 : -2} className="-mt-7 mb-3.5 max-w-[90%] overflow-hidden text-ellipsis">
        {connector.name}
      </Tape>
      <span className={`relative grid size-28 place-items-center rounded-[20px] border bg-surface-2 ${connector.status === "error" ? "border-danger/35" : "border-line-2"}`}>
        <span className="relative size-16 rounded-full border-[1.5px] border-line-2 bg-bg">
          {[
            "left-[18px] top-[22px]",
            "right-[18px] top-[22px]",
            "left-[28px] bottom-[16px]",
          ].map((pos) => (
            <i key={pos} className={`absolute size-2 rounded-full bg-surface-3 ${pos}`} />
          ))}
          {plugged && (
            <span className="absolute inset-[7px] grid animate-pop place-content-center gap-1.5 rounded-full border-[1.5px] border-line-2 bg-plug">
              <i className="h-0.5 w-5 rounded bg-wire" />
              <i className="h-0.5 w-5 rounded bg-wire" />
            </span>
          )}
        </span>
        <i className={`absolute top-3 right-3 size-2 rounded-full transition-colors duration-500 ${LED[connector.status]}`} />
      </span>
      <span className="mt-auto flex flex-col items-center gap-1 pt-3 text-center">
        {connector.status === "connected" && (
          <>
            <span className="font-mono text-xs">{connector.tools.length} ferramentas</span>
            <span className="text-xs text-muted">ligado {timeAgo(connector.toolsAt)}</span>
          </>
        )}
        {connector.status === "pending" && <span className="font-mono text-xs text-muted">esperando o login no navegador</span>}
        {connector.status === "error" && <span className="line-clamp-2 font-mono text-xs text-danger">{connector.lastError ?? "precisa religar"}</span>}
      </span>
    </button>
  );
}

export default function ConnectorsView(): JSX.Element {
  const [connectors, setConnectors] = useState<Connector[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: "", url: "" });
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    try {
      setConnectors(await api.listConnectors());
      setError(null);
    } catch (err) {
      console.error("[ConnectorsView.load]", err);
      setError(friendlyError(err));
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const selected = connectors?.find((c) => c.id === selectedId) ?? null;

  const run = async (label: string, action: () => Promise<void>): Promise<void> => {
    setBusy(true);
    try {
      await action();
      setError(null);
    } catch (err) {
      console.error(`[ConnectorsView.${label}]`, err);
      setError(friendlyError(err));
    } finally {
      setBusy(false);
      await load();
    }
  };

  /** Abre o login do serviço no navegador; o retorno chega ao servidor local e a parede atualiza sozinha. */
  const authorize = async (authorizationUrl: string | null): Promise<void> => {
    if (authorizationUrl) await openUrl(authorizationUrl);
  };

  const create = (event: FormEvent): Promise<void> => {
    event.preventDefault();
    return run("create", async () => {
      const { connector, authorizationUrl } = await api.createConnector(form.name, form.url);
      setSelectedId(connector.id);
      setAdding(false);
      setForm({ name: "", url: "" });
      await authorize(authorizationUrl);
    });
  };

  const reconnect = (connector: Connector): Promise<void> =>
    run("reconnect", async () => {
      const { authorizationUrl } = await api.connectConnector(connector.id);
      await authorize(authorizationUrl);
    });

  const refresh = (connector: Connector): Promise<void> =>
    run("refresh", async () => {
      await api.refreshConnector(connector.id);
    });

  const remove = (connector: Connector): Promise<void> =>
    run("remove", async () => {
      await api.deleteConnector(connector.id);
      setConfirming(false);
      setSelectedId(null);
    });

  return (
    <div className="flex min-h-full flex-col">
      <header className="flex items-start justify-between gap-6">
        <div>
          <h1 className="text-[22px] font-medium tracking-tight">Conectores</h1>
          <p className="mt-1 text-[13px] text-muted">Serviços ligados uma vez, por login seguro, e compartilhados com todos os agentes.</p>
        </div>
        <Button variant="primary" onClick={() => setAdding(!adding)}>
          <AdicionarIcon size={16} />
          Adicionar conector
        </Button>
      </header>

      <Collapse open={error !== null}>
        <p className="mt-4 flex items-center gap-2 rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          <AlertaIcon size={16} className="shrink-0" />
          {error}
        </p>
      </Collapse>

      <Collapse open={adding}>
        <form onSubmit={create} className="mt-5 rounded-card border border-line-2 bg-surface p-5">
          <h2 className="text-[15px] font-medium">Ligar um serviço</h2>
          <p className="mt-1 max-w-[70ch] text-[13px] text-muted">
            Cole o endereço do servidor MCP do serviço. O login abre no navegador: você autoriza lá e o ConfigIT recebe só a permissão, nunca a sua senha.
          </p>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Atalhos">
            {SUGGESTIONS.map((s, i) => (
              <button key={s.name} type="button" onClick={() => setForm(s)}>
                <Tape ghost={form.url !== s.url} tilt={i % 2 ? 2 : -2}>
                  {s.name}
                </Tape>
              </button>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Nome"
              aria-label="Nome do conector"
              maxLength={40}
              className="h-9 w-44 rounded-control border border-line-2 bg-bg px-3 text-sm placeholder:text-faint"
            />
            <input
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              placeholder="https://mcp.exemplo.com/mcp"
              aria-label="Endereço do servidor MCP"
              className="h-9 flex-1 rounded-control border border-line-2 bg-bg px-3 font-mono text-xs placeholder:text-faint"
            />
            <Button type="submit" variant="primary" disabled={busy || !form.name.trim() || !form.url.trim()}>
              <ExternoIcon size={15} />
              Ligar e fazer login
            </Button>
          </div>
        </form>
      </Collapse>

      <div className="mt-10 grid auto-rows-[262px] grid-cols-[repeat(auto-fill,minmax(220px,1fr))] content-start gap-x-3.5 gap-y-[30px]">
        {connectors?.map((c, i) => (
          <Plate key={c.id} connector={c} index={i} selected={c.id === selectedId} onSelect={() => { setSelectedId(c.id === selectedId ? null : c.id); setConfirming(false); }} />
        ))}
        {connectors !== null && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex animate-enter flex-col items-center justify-center gap-2 rounded-[18px] border border-dashed border-line-2 text-[13px] text-muted transition-colors duration-200 hover:border-ink/30 hover:text-ink"
          >
            <AdicionarIcon size={20} />
            Conectar outro
            <small className="font-mono text-[11px] text-muted">Linear, Notion ou qualquer MCP</small>
          </button>
        )}
      </div>

      <Collapse open={selected !== null}>
        {selected && (
          <section key={selected.id} className="mt-6 animate-enter rounded-card border border-ink/20 bg-surface p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-[17px] font-medium">{selected.name}</h2>
                <p className="mt-0.5 truncate font-mono text-xs text-muted">{selected.url}</p>
                <p className="mt-2 text-xs text-muted">
                  Os agentes veem as ferramentas com o prefixo <code className="font-mono text-ink">{selected.slug}__</code>
                  {selected.authorized ? ", com o login que você autorizou." : "."}
                </p>
              </div>
              <div className="flex gap-2">
                {selected.status === "connected" && (
                  <Button onClick={() => refresh(selected)} disabled={busy}>
                    <AtualizarIcon size={15} />
                    Atualizar
                  </Button>
                )}
                {selected.status !== "connected" && (
                  <Button variant="primary" onClick={() => reconnect(selected)} disabled={busy}>
                    <AtualizarIcon size={15} />
                    {selected.status === "pending" ? "Abrir login de novo" : "Religar"}
                  </Button>
                )}
                <Button variant="danger" onClick={() => setConfirming(true)} disabled={busy}>
                  <RemoverIcon size={15} />
                  Desligar
                </Button>
              </div>
            </div>
            <Collapse open={confirming}>
              <div className="mt-4 flex items-center gap-3 rounded-control border border-danger/40 bg-danger/10 p-3" role="alertdialog" aria-label={`Desligar ${selected.name}`}>
                <p className="flex-1 text-[13px]">Desligar {selected.name}? As ferramentas somem para todos os agentes e o login guardado é apagado.</p>
                <Button variant="danger" onClick={() => remove(selected)} disabled={busy}>
                  Desligar agora
                </Button>
                <Button onClick={() => setConfirming(false)}>Cancelar</Button>
              </div>
            </Collapse>
            {selected.tools.length > 0 && (
              <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-x-6 font-mono text-xs">
                {selected.tools.map((t) => (
                  <li key={t.name} className="truncate border-b border-line py-[7px] text-muted" title={t.description}>
                    <span className="text-ink">{t.name}</span>
                    {t.description && <span className="ml-2 font-sans">{t.description}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </Collapse>
    </div>
  );
}
