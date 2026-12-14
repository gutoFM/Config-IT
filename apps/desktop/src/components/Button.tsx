import type { ButtonHTMLAttributes, JSX } from "react";

type Variant = "primary" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-ink text-bg hover:bg-ink/90",
  ghost: "border border-line text-ink hover:bg-surface-2",
  danger: "border border-line text-danger hover:bg-danger/10",
};

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

export default function Button({ variant = "ghost", className = "", ...props }: Props): JSX.Element {
  return (
    <button
      type="button"
      className={`inline-flex h-9 items-center gap-2 rounded-control px-3.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
