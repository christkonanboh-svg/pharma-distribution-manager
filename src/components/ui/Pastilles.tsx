import { cn } from "@/lib/cn";
import { formatNombre } from "@/lib/format";

export interface OptionPastille<T extends string> {
  id: T;
  label: string;
  /** Nombre d'éléments concernés ; avec `attendu`, « … » s'affiche tant qu'il n'est pas connu. */
  n?: number;
  attendu?: boolean;
}

interface PastillesProps<T extends string> {
  titre: string;
  valeur: T;
  onChange: (v: T) => void;
  options: OptionPastille<T>[];
}

/** Filtre en boutons : « Titre : option (nombre) ». Le choix actif est plein, les autres au trait. */
export function Pastilles<T extends string>({ titre, valeur, onChange, options }: PastillesProps<T>) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="mr-1 font-semibold text-fg">{titre} :</span>
      <div role="group" aria-label={titre} className="flex flex-wrap gap-2">
        {options.map((o) => {
          const actif = valeur === o.id;
          const avecNombre = o.n !== undefined || o.attendu;
          return (
            <button
              key={o.id || "tous"}
              type="button"
              aria-pressed={actif}
              onClick={() => onChange(o.id)}
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-lg border px-4 font-semibold transition-colors",
                actif ? "border-accent bg-accent text-accent-fg" : "border-line-strong bg-surface text-fg hover:border-accent",
              )}
            >
              {o.label}
              {avecNombre ? (
                <span
                  className={cn(
                    "min-w-7 rounded-full px-2 text-center text-sm tabular-nums",
                    actif ? "bg-accent-fg/20 text-accent-fg" : o.n ? "bg-surface-3 text-fg" : "bg-surface-2 text-fg-subtle",
                  )}
                >
                  {o.n === undefined ? "…" : formatNombre(o.n)}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
