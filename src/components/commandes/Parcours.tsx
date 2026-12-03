import { Check } from "lucide-react";
import type { Commande } from "@/api/types";
import { Badge } from "@/components/ui/Badge";
import { etapesCommande } from "@/domain/commandes";
import { statutCommande, type StatutCommande } from "@/domain/statuts";
import { cn } from "@/lib/cn";

/** Frise horizontale des étapes : les statuts avancent dans un seul sens (RG-07). */
export function SuiviCommande({ commande }: { commande: Pick<Commande, "statut"> }) {
  if (commande.statut === "ANNULEE") {
    return (
      <Badge tone="rose" dot>
        Commande annulée
      </Badge>
    );
  }
  const courant = etapesCommande.indexOf(commande.statut);
  return (
    <ol className="grid grid-cols-6" aria-label="Avancement de la commande">
      {etapesCommande.map((etape, i) => {
        const fait = i < courant;
        const ici = i === courant;
        return (
          <li key={etape} className="relative flex flex-col items-center text-center" aria-current={ici ? "step" : undefined}>
            {i > 0 ? (
              <span
                aria-hidden
                className={cn("absolute top-[9px] right-1/2 left-[-50%] h-0.5", i <= courant ? "bg-accent" : "bg-line")}
              />
            ) : null}
            <span
              aria-hidden
              className={cn(
                "relative z-10 grid size-5 place-items-center rounded-full border-2",
                fait && "border-accent bg-accent text-accent-fg",
                ici && "border-accent bg-surface",
                !fait && !ici && "border-line-strong bg-surface",
              )}
            >
              {fait ? <Check className="size-3" strokeWidth={3} /> : ici ? <span className="size-2 rounded-full bg-accent" /> : null}
            </span>
            <span
              className={cn(
                "mt-2 px-0.5 text-sm leading-tight",
                ici ? "font-bold text-fg" : fait ? "text-fg-muted" : "text-fg-subtle",
              )}
            >
              {statutCommande[etape].label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Six petits segments : l'avancement d'une commande dans une liste. */
export function PointsEtapes({ statut, className }: { statut: StatutCommande; className?: string }) {
  const annulee = statut === "ANNULEE";
  const courant = etapesCommande.indexOf(statut);
  return (
    <span aria-hidden className={cn("inline-flex gap-0.5", className)}>
      {etapesCommande.map((e, i) => (
        <span
          key={e}
          className={cn("h-1.5 w-3 rounded-full", annulee ? "t-rose bg-tone/40" : i <= courant ? "bg-accent" : "bg-surface-3")}
        />
      ))}
    </span>
  );
}
