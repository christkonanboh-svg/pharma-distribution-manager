import { Moon, Sun } from "lucide-react";
import { Tooltip } from "@/components/ui/Tooltip";
import { cn } from "@/lib/cn";
import { setThemePreference, useThemeResolu } from "@/lib/theme";

/**
 * Bascule directe clair / sombre. `surCadre` : posée sur le cadre bleu foncé
 * (en-tête de l'espace client), elle prend les couleurs du cadre.
 */
export function BasculeTheme({ surCadre = false }: { surCadre?: boolean }) {
  const sombre = useThemeResolu() === "dark";
  const label = sombre ? "Passer au thème clair" : "Passer au thème sombre";
  const Icone = sombre ? Sun : Moon;
  return (
    <Tooltip label={label} side="bottom">
      <button
        type="button"
        aria-label={label}
        onClick={() => setThemePreference(sombre ? "light" : "dark")}
        className={cn(
          "inline-flex size-10 shrink-0 items-center justify-center rounded-md transition-colors",
          surCadre ? "text-frame-muted hover:bg-frame-2 hover:text-frame-fg" : "text-fg-muted hover:bg-surface-2 hover:text-fg",
        )}
      >
        <Icone key={sombre ? "soleil" : "lune"} className="size-5 animate-[pop-in_220ms_ease-out]" strokeWidth={1.75} aria-hidden />
      </button>
    </Tooltip>
  );
}
