import type { JSX } from "react";

interface Props {
  values: number[];
  /** Destaca a hora atual. */
  nowIndex?: number;
  className?: string;
  label: string;
}

/** Barras das 24 horas do dia; a hora atual fica na tinta. */
export default function HourBars({ values, nowIndex, className = "", label }: Props): JSX.Element {
  const max = Math.max(1, ...values);
  return (
    <div className={`flex items-end gap-[3px] ${className}`} role="img" aria-label={label}>
      {values.map((value, hour) => (
        <i
          key={hour}
          className={`min-h-[2px] flex-1 rounded-[2px] transition-[height,background-color] duration-500 ease-(--ease-fluid) ${hour === nowIndex ? "bg-ink" : "bg-wire"}`}
          style={{ height: `${(value / max) * 100}%` }}
        />
      ))}
    </div>
  );
}
