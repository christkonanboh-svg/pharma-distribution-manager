import { cn } from "@/lib/cn";

/** Croix de pharmacie dont le bras droit devient une flèche : la distribution. */
export function LogoMark({ size = 30, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={cn("shrink-0", className)}>
      <rect width="32" height="32" rx="8" className="fill-accent" />
      <path
        d="M13 8.5v15M7.5 16h16M19 11.5l4.5 4.5-4.5 4.5"
        fill="none"
        stroke="#fff"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface LogoProps {
  className?: string;
  /** Sur le cadre sombre de la navigation. */
  inverse?: boolean;
  /** Ajoute « Distribution pharmaceutique » sous le sigle. */
  complet?: boolean;
}

export function Logo({ className, inverse = false, complet = false }: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="leading-tight">
        <span className={cn("block text-base font-bold tracking-tight", inverse ? "text-frame-fg" : "text-fg")}>DPCI</span>
        {complet ? (
          <span className={cn("block text-xs", inverse ? "text-frame-muted" : "text-fg-subtle")}>
            Distribution pharmaceutique
          </span>
        ) : null}
      </span>
    </span>
  );
}
