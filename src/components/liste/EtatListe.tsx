import type { UseQueryResult } from "@tanstack/react-query";
import { CircleAlert, RotateCw, SearchX, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { Page } from "@/api/types";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { formatNombre } from "@/lib/format";

interface Props<T> {
  requete: UseQueryResult<Page<T>>;
  /** Texte de chargement, ex. « Chargement des produits… ». */
  chargement: string;
  /** Mot au singulier et au pluriel pour le décompte, ex. ["produit", "produits"]. */
  unite: [string, string];
  icone: LucideIcon;
  vide: { titre: string; texte: string; action?: ReactNode };
  filtresActifs: boolean;
  onEffacerFiltres: () => void;
  children: (elements: T[]) => ReactNode;
}

/**
 * Les quatre états d'une liste : chargement, erreur avec relance, vide (avec
 * ou sans filtres) et contenu, suivi du décompte.
 */
export function EtatListe<T>({
  requete,
  chargement,
  unite,
  icone,
  vide,
  filtresActifs,
  onEffacerFiltres,
  children,
}: Props<T>) {
  if (requete.isPending) {
    return (
      <div className="flex items-center justify-center gap-2.5 py-16 text-sm text-fg-muted">
        <Spinner />
        {chargement}
      </div>
    );
  }
  if (requete.isError) {
    return (
      <EmptyState
        icon={CircleAlert}
        title="Liste indisponible"
        action={
          <Button icon={RotateCw} onClick={() => void requete.refetch()}>
            Réessayer
          </Button>
        }
      >
        {requete.error.message}
      </EmptyState>
    );
  }
  const { count, results } = requete.data;
  if (results.length === 0) {
    return filtresActifs ? (
      <EmptyState
        icon={SearchX}
        title="Aucun résultat"
        action={<Button onClick={onEffacerFiltres}>Effacer les filtres</Button>}
      >
        Modifiez la recherche ou les filtres.
      </EmptyState>
    ) : (
      <EmptyState icon={icone} title={vide.titre} action={vide.action}>
        {vide.texte}
      </EmptyState>
    );
  }
  return (
    <div aria-busy={requete.isFetching || undefined} className={requete.isPlaceholderData ? "opacity-60" : undefined}>
      {children(results)}
      <p className="border-t border-line px-5 py-3 text-xs text-fg-subtle">
        {formatNombre(count)} {count > 1 ? unite[1] : unite[0]}
        {filtresActifs ? " correspondant aux filtres" : ""}
      </p>
    </div>
  );
}

/** Bandeau de recherche et de filtres en tête de carte. */
export function BarreFiltres({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center">{children}</div>;
}
