import type { JSX } from "react";
import type { Agent } from "../lib/types";
import Tape from "./Tape";

export type Light = "on" | "idle" | "err";

/** Geometria da régua deitada, no espaço do viewBox. */
const MIN_SOCKETS = 6;
const FIRST_X = 180;
const SLOT = 132;
const TAIL = 116;
const HEIGHT = 236;
const CY = 125;
const TAPE_Y = 47;
const SOCKET_HIT = 92;
const HOLES: [number, number][] = [
  [-9, -4],
  [9, -4],
  [0, 9],
];
const LIGHT_CLASS: Record<Light, string> = { on: "fill-ok", idle: "fill-faint", err: "fill-danger" };

export function stripGeometry(agentCount: number): { width: number; xs: number[] } {
  const sockets = Math.max(MIN_SOCKETS, agentCount + 1);
  const xs = Array.from({ length: sockets }, (_, i) => FIRST_X + i * SLOT);
  return { width: FIRST_X + (sockets - 1) * SLOT + TAIL, xs };
}

interface Props {
  agents: Agent[];
  selectedId: string | null;
  lights: Record<string, Light>;
  adding: boolean;
  onSelect: (id: string) => void;
  onAdd: () => void;
  /** Botão direito sobre um plugue. */
  onMenu?: (id: string, x: number, y: number) => void;
}

/** A régua de tomadas: cada agente ligado é um plugue; só o selecionado tem cabo, que desce até o detalhe. */
export default function PowerStrip({ agents, selectedId, lights, adding, onSelect, onAdd, onMenu }: Props): JSX.Element {
  const { width, xs } = stripGeometry(agents.length);
  const pct = (x: number, total: number) => `${(x / total) * 100}%`;

  return (
    <div className="relative w-full" style={{ aspectRatio: `${width} / ${HEIGHT}` }}>
      <svg viewBox={`0 0 ${width} ${HEIGHT}`} className="absolute inset-0 h-full w-full" aria-hidden="true">
        <rect x="18" y="60" width={width - 36} height="130" rx="65" className="fill-surface stroke-line-2" strokeWidth="1.5" />
        <rect x="58" y="95" width="62" height="60" rx="11" className="fill-surface-2 stroke-line-2" strokeWidth="1.5" />
        <rect x="71" y="104" width="36" height="42" rx="7" className="fill-surface-3" />
        <path d="M80 112h18" className="stroke-ok" strokeWidth="3" strokeLinecap="round" />
        {xs.map((x, i) => {
          const agent = agents[i];
          const selected = agent && agent.id === selectedId;
          return (
            <g key={x}>
              {selected && (
                <>
                  <path
                    pathLength={1}
                    strokeDasharray="1"
                    d={`M${x} ${CY + 30} C ${x} ${CY + 70}, ${x + 26} ${CY + 66}, ${x + 20} ${CY + 88} S ${x} ${HEIGHT - 14}, ${x} ${HEIGHT}`}
                    className="animate-draw fill-none stroke-muted"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                  <circle cx={x} cy={CY} r="46" className="origin-center animate-pop fill-none stroke-ink [transform-box:fill-box]" strokeWidth="1.5" />
                </>
              )}
              <circle cx={x} cy={CY} r="38" className="fill-bg stroke-line-2" strokeWidth="1.5" />
              {agent ? (
                <>
                  <circle cx={x} cy={CY} r="30" className="fill-plug stroke-line-2" strokeWidth="1.5" />
                  <path d={`M${x - 9} ${CY - 6}h18 M${x - 9} ${CY}h18 M${x - 9} ${CY + 6}h18`} className="stroke-wire" strokeWidth="2" strokeLinecap="round" />
                  <circle cx={x + 27} cy={CY - 27} r="4.5" className={`${LIGHT_CLASS[lights[agent.id] ?? "idle"]} stroke-surface transition-[fill] duration-500`} strokeWidth="2" />
                </>
              ) : (
                HOLES.map(([dx, dy]) => <circle key={`${dx}${dy}`} cx={x + dx} cy={CY + dy} r="4" className="fill-surface-3" />)
              )}
            </g>
          );
        })}
      </svg>

      {xs.map((x, i) => {
        const agent = agents[i];
        return (
          <div key={x}>
            {agent ? (
              <Tape className="absolute z-[1] max-w-[150px] -translate-x-1/2 animate-tape overflow-hidden text-ellipsis" tilt={i % 2 ? 2 : -2} style={{ left: pct(x, width), top: pct(TAPE_Y, HEIGHT) }}>
                {agent.name}
              </Tape>
            ) : (
              <Tape ghost className={`absolute z-[1] -translate-x-1/2 ${adding && i === agents.length ? "text-ink" : ""}`} tilt={i % 2 ? 2 : -2} style={{ left: pct(x, width), top: pct(TAPE_Y, HEIGHT) }}>
                + ligar
              </Tape>
            )}
            <button
              type="button"
              aria-label={agent ? `Ver ${agent.name}` : "Ligar um agente"}
              aria-pressed={agent ? agent.id === selectedId : undefined}
              onClick={() => (agent ? onSelect(agent.id) : onAdd())}
              onContextMenu={(event) => {
                if (!agent || !onMenu) return;
                event.preventDefault();
                onMenu(agent.id, event.clientX, event.clientY);
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-[scale] duration-150 active:scale-95"
              style={{ left: pct(x, width), top: pct(CY, HEIGHT), width: pct(SOCKET_HIT, width), aspectRatio: "1" }}
            />
          </div>
        );
      })}
    </div>
  );
}
