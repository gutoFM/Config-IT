import type { JSX } from "react";
import { AgentesIcon, AtividadeIcon, ConectoresIcon, ConfiguracoesIcon, MemoriaIcon, SkillsIcon, type Icon } from "./icons/src";
import Tape from "./Tape";

export type View = "agents" | "connectors" | "memory" | "skills" | "activity" | "settings";
export type ServerState = "connecting" | "ready" | "error";

interface NavItem {
  id: View;
  label: string;
  icon: Icon;
  ready: boolean;
}

/** Tomadas da régua, de cima para baixo. As que ainda não existem aparecem como "em breve". */
const NAV: NavItem[] = [
  { id: "agents", label: "Agentes", icon: AgentesIcon, ready: true },
  { id: "connectors", label: "Conectores", icon: ConectoresIcon, ready: false },
  { id: "memory", label: "Memória", icon: MemoriaIcon, ready: false },
  { id: "skills", label: "Skills", icon: SkillsIcon, ready: true },
  { id: "activity", label: "Atividade", icon: AtividadeIcon, ready: true },
];
const SETTINGS: NavItem = { id: "settings", label: "Configurações", icon: ConfiguracoesIcon, ready: false };

const SERVER_LABEL: Record<ServerState, string> = {
  connecting: "Ligando o servidor",
  ready: "Servidor ligado",
  error: "Servidor desligado",
};
const SERVER_LIGHT: Record<ServerState, string> = { connecting: "bg-faint", ready: "bg-ok", error: "bg-danger" };

interface Props {
  view: View;
  onChange: (view: View) => void;
  server: ServerState;
  serverAddress: string | null;
}

/** Dica que aparece ao passar o mouse ou focar pelo teclado. */
function Tip({ children }: { children: string }): JSX.Element {
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute top-1/2 left-[52px] z-30 -translate-y-1/2 -rotate-2 whitespace-nowrap bg-surface-3 px-2 py-1.5 font-mono text-[11px] leading-none text-ink scale-95 opacity-0 outline outline-1 outline-line-2 transition-[opacity,scale] duration-200 ease-(--ease-fluid) group-hover:scale-100 group-hover:opacity-100 group-focus-visible:scale-100 group-focus-visible:opacity-100"
    >
      {children}
    </span>
  );
}

function Socket({ item, active, onChange }: { item: NavItem; active: boolean; onChange: (view: View) => void }): JSX.Element {
  const NavIcon = item.icon;
  return (
    <button
      type="button"
      aria-label={item.ready ? item.label : `${item.label}, em breve`}
      aria-current={active ? "page" : undefined}
      aria-disabled={!item.ready || undefined}
      onClick={() => item.ready && onChange(item.id)}
      className={`group relative grid size-[38px] place-items-center rounded-full border transition-[color,background-color,border-color,outline-color,outline-offset] duration-300 ease-(--ease-fluid) active:scale-95 ${
        active
          ? "border-ink/20 bg-surface-3 text-accent outline outline-[1.5px] outline-offset-[3px] outline-ink"
          : item.ready
            ? "border-line-2 bg-bg text-faint hover:text-ink"
            : "cursor-default border-line bg-bg text-faint/50"
      }`}
    >
      <NavIcon size={18} />
      {active ? (
        <Tape className="pointer-events-none absolute top-1/2 left-[46px] z-20 origin-left -translate-y-1/2 animate-tape">{item.label}</Tape>
      ) : (
        <Tip>{item.ready ? item.label : `${item.label}: em breve`}</Tip>
      )}
    </button>
  );
}

/** Barra lateral: a régua em pé da logo. O interruptor mostra o servidor; cada item é uma tomada. */
export default function Rail({ view, onChange, server, serverAddress }: Props): JSX.Element {
  const serverText = server === "ready" && serverAddress ? `${SERVER_LABEL[server]} em ${serverAddress}` : SERVER_LABEL[server];
  return (
    <nav aria-label="Navegação" className="relative z-10 flex w-[84px] shrink-0 flex-col items-center pt-[var(--titlebar-h)] pb-[18px]">
      <div className="flex w-[54px] flex-col items-center gap-2.5 rounded-[27px] border-[1.5px] border-line-2 bg-surface pt-3 pb-3.5">
        <div className="group relative mb-1 grid h-[26px] w-8 place-items-center rounded-[7px] border border-line-2 bg-surface-2" tabIndex={0} aria-label={serverText}>
          <i className={`h-[3px] w-3.5 rounded-sm transition-colors duration-500 ${SERVER_LIGHT[server]}`} />
          <Tip>{serverText}</Tip>
        </div>
        {NAV.map((item) => (
          <Socket key={item.id} item={item} active={view === item.id} onChange={onChange} />
        ))}
      </div>
      <div className="mt-auto">
        <Socket item={SETTINGS} active={view === SETTINGS.id} onChange={onChange} />
      </div>
    </nav>
  );
}
