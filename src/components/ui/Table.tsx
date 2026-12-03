import { useLayoutEffect, useRef, type HTMLAttributes, type TdHTMLAttributes, type ThHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/**
 * Sur téléphone (moins de 640 px), chaque ligne devient une fiche empilée
 * (classe `tableau-adaptatif`, styles dans index.css) : chaque valeur reprend
 * l'intitulé de sa colonne, recopié ici depuis l'en-tête dans `data-label`.
 *
 * Le conteneur est `relative` : sans ça, un élément `sr-only` (position absolue)
 * dans une cellule s'échappe de la zone défilante et élargit toute la page.
 */
export function Table({ className, ...props }: HTMLAttributes<HTMLTableElement>) {
  const ref = useRef<HTMLTableElement>(null);

  useLayoutEffect(() => {
    const table = ref.current;
    if (!table) return;
    const etiqueter = () => {
      // Intitulés visibles des colonnes ; la première colonne (le nom) et les colonnes sans titre n'en reçoivent pas.
      const titres = [...table.querySelectorAll(":scope > thead th")].map((th) =>
        th.querySelector(".sr-only") ? "" : (th.textContent ?? "").trim(),
      );
      table.querySelectorAll(":scope > tbody > tr").forEach((tr) => {
        [...tr.children].forEach((cellule, i) => {
          const titre = i > 0 ? titres[i] : "";
          if (titre) {
            if (cellule.getAttribute("data-label") !== titre) cellule.setAttribute("data-label", titre);
          } else if (cellule.hasAttribute("data-label")) {
            cellule.removeAttribute("data-label");
          }
        });
      });
    };
    etiqueter();
    // Les lignes changent avec les filtres : on réétiquette à chaque ajout ou retrait.
    const observateur = new MutationObserver(etiqueter);
    observateur.observe(table, { childList: true, subtree: true, characterData: true });
    return () => observateur.disconnect();
  }, []);

  return (
    <div className="relative w-full overflow-x-auto">
      <table ref={ref} className={cn("tableau-adaptatif w-full border-collapse text-sm", className)} {...props} />
    </div>
  );
}

export function THead(props: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead {...props} />;
}

export function TBody({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("[&>tr:last-child>td]:border-b-0", className)} {...props} />;
}

export function Tr({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn("transition-colors [tbody>&]:hover:bg-surface-2", className)} {...props} />;
}

interface CellProps {
  /** Nombres : alignés à droite, chiffres à chasse égale. */
  numeric?: boolean;
}

export function Th({ numeric, className, ...props }: ThHTMLAttributes<HTMLTableCellElement> & CellProps) {
  return (
    <th
      scope="col"
      className={cn(
        "h-10 border-b border-line-strong px-3 text-left text-xs font-semibold whitespace-nowrap text-fg-subtle first:pl-5 last:pr-5",
        numeric && "text-right",
        className,
      )}
      {...props}
    />
  );
}

export function Td({ numeric, className, ...props }: TdHTMLAttributes<HTMLTableCellElement> & CellProps) {
  return (
    <td
      className={cn(
        // h-12 reste la hauteur minimale ; py-2.5 aère les cellules sur deux lignes (nom + code, date + étiquette).
        "h-12 border-b border-line px-3 py-2.5 align-middle first:pl-5 last:pr-5",
        numeric && "text-right tabular-nums",
        className,
      )}
      {...props}
    />
  );
}
