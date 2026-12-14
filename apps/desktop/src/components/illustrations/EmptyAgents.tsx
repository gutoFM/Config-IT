import { type JSX, useId } from "react";

const PEN_INK = "#0b0b0c"; // rabisco de caneta sobre a fita

/** Régua sem nada ligado: uma fita escrita e duas em branco. Traço feito à mão, como a logo. */
export default function EmptyAgents({ className = "" }: { className?: string }): JSX.Element {
  const filterId = `mao-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const hand = `url(#${filterId})`;
  const socket = (x: number) => (
    <g transform={`translate(${x} 57)`}>
      <circle r="8" fill="none" stroke="currentColor" strokeWidth={2.2} />
      <circle cx="-3" cy="-1.2" r="1.4" fill="currentColor" />
      <circle cx="3" cy="-1.2" r="1.4" fill="currentColor" />
      <circle cx="0" cy="3" r="1.4" fill="currentColor" />
    </g>
  );

  return (
    <svg viewBox="0 0 160 90" className={className} role="img" aria-label="Régua sem nenhum agente ligado">
      <defs>
        <filter id={filterId} x="-5%" y="-10%" width="110%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves={2} seed={4} />
          <feDisplacementMap in="SourceGraphic" scale={2.6} />
        </filter>
      </defs>
      <g filter={hand} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <rect x="14" y="40" width="132" height="34" rx="17" strokeWidth={2.5} />
        <rect x="26" y="50" width="15" height="14" rx="4" strokeWidth={2.2} />
      </g>
      <g filter={hand}>
        {socket(66)}
        {socket(96)}
        {socket(126)}
      </g>
      <g filter={hand}>
        <g transform="rotate(-5 66 36)">
          <rect x="53" y="30" width="26" height="13" fill="var(--color-accent)" />
          <path d="M57 37 q3 -3 6 0 t6 0 t6 -1" fill="none" stroke={PEN_INK} strokeWidth={1.5} />
        </g>
        <rect x="84" y="30" width="24" height="13" fill="none" stroke="var(--color-accent)" strokeWidth={1.4} strokeDasharray="3 3" transform="rotate(3 96 36)" />
        <rect x="114" y="30" width="24" height="13" fill="none" stroke="var(--color-accent)" strokeWidth={1.4} strokeDasharray="3 3" transform="rotate(-2 126 36)" />
      </g>
    </svg>
  );
}
