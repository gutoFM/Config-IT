import { type JSX, useState } from "react";
import { ConfirmarIcon, CopiarIcon } from "./icons/src";

const COPIED_FEEDBACK_MS = 1500;

interface Props {
  label: string;
  value: string;
}

export default function CopyBlock({ label, value }: Props): JSX.Element {
  const [copied, setCopied] = useState(false);

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
    } catch (error) {
      console.error("[CopyBlock]", error);
    }
  };

  return (
    <div className="rounded-control border border-line bg-bg">
      <div className="flex items-center justify-between border-b border-line px-3 py-1.5">
        <span className="text-xs text-muted">{label}</span>
        <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 rounded-control text-xs text-muted transition-colors duration-200 hover:text-ink active:scale-95">
          <span key={copied ? "ok" : "copy"} className="inline-flex animate-pop items-center gap-1.5">
            {copied ? <ConfirmarIcon size={14} className="text-ok" /> : <CopiarIcon size={14} />}
            {copied ? "Copiado" : "Copiar"}
          </span>
        </button>
      </div>
      <pre className="overflow-x-auto px-3 py-2.5 font-mono text-xs leading-relaxed text-ink">{value}</pre>
    </div>
  );
}
