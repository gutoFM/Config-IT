import type { JSX, ReactNode } from "react";

interface Props {
  open: boolean;
  children: ReactNode;
  className?: string;
}

/**
 * Abre e fecha a altura do conteúdo com fluidez (linha do grid de 0fr a 1fr), sem medir em JS.
 * Fechado, o conteúdo fica inerte: fora do foco do teclado e do leitor de tela.
 */
export default function Collapse({ open, children, className = "" }: Props): JSX.Element {
  return (
    <div
      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-(--ease-fluid) ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"} ${className}`}
      inert={!open}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}
