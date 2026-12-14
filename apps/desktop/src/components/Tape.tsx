import type { HTMLAttributes, JSX } from "react";

interface Props extends HTMLAttributes<HTMLSpanElement> {
  /** Fita tracejada: o lugar que ainda espera algo. */
  ghost?: boolean;
  tilt?: number;
}

/** Fita crepe da marca: etiqueta escrita (creme) ou lugar vazio (tracejada). */
export default function Tape({ ghost = false, tilt = -2, className = "", style, ...props }: Props): JSX.Element {
  return (
    <span
      className={`inline-block whitespace-nowrap px-2 py-[5px] font-mono text-[11px] leading-none font-medium ${
        ghost ? "text-muted outline-[1.4px] -outline-offset-[1.4px] outline-accent/55 outline-dashed" : "bg-accent text-bg"
      } ${className}`}
      style={{ transform: `rotate(${tilt}deg)`, ...style }}
      {...props}
    />
  );
}
