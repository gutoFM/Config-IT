import { type JSX, useEffect, useState } from "react";
import Rail, { type ServerState, type View } from "./components/Rail";
import { connectServer } from "./lib/api";
import { friendlyError } from "./lib/errors";
import ActivityView from "./views/ActivityView";
import AgentsView from "./views/AgentsView";
import ConnectorsView from "./views/ConnectorsView";
import MemoryView from "./views/MemoryView";
import SkillsView from "./views/SkillsView";

type Status = { state: "connecting" } | { state: "ready"; url: string } | { state: "error"; message: string };

export default function App(): JSX.Element {
  const [status, setStatus] = useState<Status>({ state: "connecting" });
  const [view, setView] = useState<View>("agents");

  useEffect(() => {
    connectServer()
      .then((info) => setStatus({ state: "ready", url: info.url }))
      .catch((error) => {
        console.error("[App.connectServer]", error);
        setStatus({ state: "error", message: friendlyError(error) });
      });
  }, []);

  const server: ServerState = status.state;
  const address = status.state === "ready" ? status.url.replace("http://", "") : null;

  return (
    <div className="relative flex h-full">
      {/* Faixa invisível no topo para arrastar a janela; no Mac os botões da janela ficam por cima do conteúdo. */}
      <div data-tauri-drag-region className="absolute inset-x-0 top-0 z-20 h-[var(--titlebar-h)]" />
      <Rail view={view} onChange={setView} server={server} serverAddress={address} />
      <main className="min-w-0 flex-1 overflow-y-auto pt-[calc(var(--titlebar-h)+6px)] pr-10 pb-[26px] pl-[60px]">
        <div key={view} className="mx-auto h-full max-w-[1280px] animate-enter">
          {status.state === "connecting" && <p className="text-sm text-muted">Ligando o servidor local...</p>}
          {status.state === "error" && <p className="text-sm text-danger">{status.message}</p>}
          {status.state === "ready" &&
            (view === "activity" ? <ActivityView /> : view === "skills" ? <SkillsView /> : view === "memory" ? <MemoryView /> : view === "connectors" ? <ConnectorsView /> : <AgentsView serverUrl={status.url} />)}
        </div>
      </main>
    </div>
  );
}
