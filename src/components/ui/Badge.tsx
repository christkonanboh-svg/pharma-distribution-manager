import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type Tone = "green" | "amber" | "rose" | "blue" | "indigo" | "violet" | "teal" | "slate";

interface BadgeProps {
  tone?: Tone;
  /** Petit point de couleur devant le libellé (statuts). */
  dot?: boolean;
  children: ReactNode;
  className?: string;
}

export function Badge({ tone = "slate", dot = false, children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        `t-${tone}`,
        "tone-soft inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap text-tone-ink",
        className,
      )}
    >
      {dot ? <span className="size-1.5 shrink-0 rounded-full bg-tone" aria-hidden /> : null}
      {children}
    </span>
  );
}

/** Pastille neutre (fond surface, bordure) : seule l’icône porte la couleur. */
export function ToneIcon({ icon: Icon, tone = "slate", className }: { icon: LucideIcon; tone?: Tone; className?: string }) {
  return (
    <span
      className={cn(
        `t-${tone}`,
        "inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-tone",
        className,
      )}
    >
      <Icon className="size-4" strokeWidth={1.75} aria-hidden />
    </span>
  );
}
