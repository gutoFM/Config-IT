import { type JSX, useEffect, useMemo, useState } from "react";
import Collapse from "../components/Collapse";
import HourBars from "../components/HourBars";
import { AlertaIcon } from "../components/icons/src";
import Tape from "../components/Tape";
import { callsByHour, errorsToday, startOfToday } from "../lib/activity";
import { api } from "../lib/api";
import { friendlyError } from "../lib/errors";
import type { ActivityEntry, ActivitySummary } from "../lib/types";

const REFRESH_MS = 3000;
const RECENT_LIMIT = 100;
const NOW_WINDOW_MS = 5 * 60_000;
const HOUR_MS = 3_600_000;

const clock = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** Trecho do fio em que a chamada cai, para os rótulos de grupo. */
function groupOf(createdAt: number): string {
  const age = Date.now() - createdAt;
  if (age < NOW_WINDOW_MS) return "agora";
  if (age < HOUR_MS) return "na última hora";
  if (createdAt >= startOfToday()) return "hoje";
  return "antes de hoje";
}

export default function ActivityView(): JSX.Element {
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [summary, setSummary] = useState<ActivitySummary | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async (): Promise<void> => {
      try {
        const [list, stats] = await Promise.all([api.listActivity(RECENT_LIMIT), api.activitySummary(startOfToday())]);
        setEntries(list);
        setSummary(stats);
        setError(null);
      } catch (err) {
        console.error("[ActivityView.load]", err);
        setError(friendlyError(err));
      }
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  const agentNames = useMemo(() => [...new Map(entries.map((e) => [e.agentId, e.agentName])).entries()], [entries]);
  const visible = filter ? entries.filter((e) => e.agentId === filter) : entries;
  const hours = callsByHour(summary, filter ?? undefined);
  const total = hours.reduce((sum, n) => sum + n, 0);
  const failures = errorsToday(summary, filter ?? undefined);

  let lastGroup = "";
  return (
    <div className="flex min-h-full flex-col">
      <header className="flex items-start justify-between gap-6">
        <div>
          <h1 className="text-[22px] font-medium tracking-tight">Atividade</h1>
          <p className="mt-1 text-[13px] text-muted">Cada chamada que passa pelo fio, ao vivo.</p>
        </div>
        {agentNames.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2 pt-1" role="group" aria-label="Filtrar por agente">
            <button type="button" aria-pressed={filter === null} onClick={() => setFilter(null)}>
              <Tape ghost={filter !== null}>todos</Tape>
            </button>
            {agentNames.map(([id, agentName], i) => (
              <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
                <Tape ghost={filter !== id} tilt={i % 2 ? -2 : 2}>
                  {agentName}
                </Tape>
              </button>
            ))}
          </div>
        )}
      </header>

      <Collapse open={error !== null}>
        <p className="mt-4 flex items-center gap-2 rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          <AlertaIcon size={16} className="shrink-0" />
          {error}
        </p>
      </Collapse>

      <div className="mt-6 grid grid-cols-[auto_1fr_auto] items-end gap-7 border-b border-line-2 pb-[18px]">
        <div>
          <b className="block text-[44px] leading-none font-medium tracking-tight tabular-nums">{total}</b>
          <span className="text-xs text-muted">chamadas hoje</span>
        </div>
        <HourBars values={hours} nowIndex={new Date().getHours()} className="h-12" label="Chamadas por hora, hoje" />
        <div className="text-right">
          <b className={`block text-[44px] leading-none font-medium tracking-tight tabular-nums ${failures > 0 ? "text-danger" : "text-muted"}`}>{failures}</b>
          <span className="text-xs text-muted">{failures === 1 ? "falhou" : "falharam"}</span>
        </div>
      </div>

      <ul key={filter ?? "todos"} className="relative mt-1.5 flex-1 before:absolute before:top-0 before:bottom-0 before:left-[5px] before:w-1 before:rounded-sm before:bg-wire">
        {visible.length === 0 && (
          <li className="py-6 pl-[30px] text-[13px] text-muted">Nenhuma chamada ainda. Quando um agente usar uma ferramenta, ela aparece aqui na hora.</li>
        )}
        {visible.flatMap((entry, index) => {
          const group = groupOf(entry.createdAt);
          const rows: JSX.Element[] = [];
          if (group !== lastGroup) {
            lastGroup = group;
            rows.push(
              <li key={`g-${group}`} className="h-[30px] animate-enter pl-[22px] leading-[34px]">
                <span className="bg-bg px-1 font-mono text-[11px] text-muted">{group}</span>
              </li>,
            );
          }
          const newest = index === 0 && group === "agora";
          rows.push(
            <li
              key={entry.id}
              className="relative grid h-10 animate-enter grid-cols-[22px_86px_150px_1fr_auto] items-center border-b border-line text-[13px]"
              style={{ animationDelay: `${Math.min(index, 12) * 25}ms` }}
            >
              <i
                className={`size-3.5 rounded-full border-[3px] border-bg outline outline-1 ${
                  !entry.ok ? "bg-danger outline-danger" : newest ? "bg-ok outline-ok" : "bg-surface-3 outline-line-2"
                }`}
              />
              <span className="font-mono text-[11.5px] text-muted">{clock.format(entry.createdAt)}</span>
              <span className="truncate pr-3">{entry.agentName}</span>
              <span className="truncate font-mono text-xs text-muted">{entry.tool}</span>
              <span className={`font-mono text-[11.5px] tabular-nums ${entry.ok ? "text-muted" : "text-danger"}`}>
                {entry.ok ? `${entry.durationMs} ms` : "falhou"}
              </span>
            </li>,
          );
          return rows;
        })}
      </ul>
    </div>
  );
}
