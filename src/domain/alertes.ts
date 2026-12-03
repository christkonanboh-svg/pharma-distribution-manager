import type { Tone } from "@/components/ui/Badge";
import { formatNombre, joursRestants } from "@/lib/format";
import type { StatutLot } from "./statuts";
import { codePeremption, etatStock, SEUIL_PEREMPTION_JOURS } from "./stock";

/** Alertes de péremption (RG-03) et de stock minimal (RG-04), et suivi des rappels (RG-08). */

export type TypeAlerte = "PEREMPTION_PROCHE" | "STOCK_MINIMAL";
export type NiveauAlerte = "ATTENTION" | "CRITIQUE";

export const typeAlerteInfo: Record<TypeAlerte, { label: string; tone: Tone }> = {
  PEREMPTION_PROCHE: { label: "Péremption", tone: "amber" },
  STOCK_MINIMAL: { label: "Stock minimal", tone: "blue" },
};

export const niveauAlerteInfo: Record<NiveauAlerte, { label: string; tone: Tone }> = {
  ATTENTION: { label: "Attention", tone: "amber" },
  CRITIQUE: { label: "Critique", tone: "rose" },
};

export const statutRappelInfo = {
  EN_COURS: { label: "En cours", tone: "rose" },
  CLOTURE: { label: "Terminé", tone: "slate" },
} as const satisfies Record<string, { label: string; tone: Tone }>;

export const statutNotificationInfo = {
  A_CONTACTER: { label: "À prévenir", tone: "amber" },
  NOTIFIE: { label: "Prévenu", tone: "green" },
} as const satisfies Record<string, { label: string; tone: Tone }>;

export interface LotSuivi {
  id: string;
  numero_lot: string;
  produit: string;
  produit_designation: string;
  date_peremption: string;
  statut: StatutLot;
  quantite: number;
}

export interface ProduitSuivi {
  id: string;
  code: string;
  designation: string;
  disponible: number;
  seuil: number;
  actif: boolean;
}

export interface AlerteCalculee {
  cle: string;
  type: TypeAlerte;
  niveau: NiveauAlerte;
  titre: string;
  detail: string;
  produit: string;
  lot: string | null;
  numero_lot: string | null;
  date_alerte: string;
}

const dateIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function moinsJours(iso: string, jours: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() - jours);
  return dateIso(d);
}

/**
 * Alertes actives à une date donnée. Un lot n'alerte que s'il reste des unités
 * en stock (disponible ou en quarantaine) ; un lot retiré n'alerte plus.
 */
export function calculerAlertes(
  lots: readonly LotSuivi[],
  produits: readonly ProduitSuivi[],
  aujourdHui: Date,
  seuilJours = SEUIL_PEREMPTION_JOURS,
): AlerteCalculee[] {
  const alertes: AlerteCalculee[] = [];

  for (const l of lots) {
    if (l.quantite <= 0 || (l.statut !== "DISPONIBLE" && l.statut !== "QUARANTAINE")) continue;
    const code = codePeremption(l.date_peremption, seuilJours, aujourdHui);
    if (code === "CONFORME") continue;
    const jours = joursRestants(l.date_peremption, aujourdHui);
    alertes.push({
      cle: `PEREMPTION:${l.id}`,
      type: "PEREMPTION_PROCHE",
      niveau: code === "PERIME" ? "CRITIQUE" : "ATTENTION",
      titre: code === "PERIME" ? `${l.produit_designation} : lot périmé en stock` : `${l.produit_designation} : péremption proche`,
      detail:
        code === "PERIME"
          ? `${formatNombre(l.quantite)} unités à retirer, périmé depuis ${formatNombre(-jours)} j.`
          : `${formatNombre(l.quantite)} unités, périme dans ${formatNombre(jours)} j.`,
      produit: l.produit,
      lot: l.id,
      numero_lot: l.numero_lot,
      date_alerte: moinsJours(l.date_peremption, seuilJours),
    });
  }

  for (const p of produits) {
    if (!p.actif) continue;
    const etat = etatStock(p.disponible, p.seuil);
    if (etat === "EN_STOCK") continue;
    alertes.push({
      cle: `STOCK:${p.id}`,
      type: "STOCK_MINIMAL",
      niveau: etat === "RUPTURE" ? "CRITIQUE" : "ATTENTION",
      titre: etat === "RUPTURE" ? `${p.designation} : rupture` : `${p.designation} : sous le seuil`,
      detail: `${formatNombre(p.disponible)} disponibles pour un seuil de ${formatNombre(p.seuil)}.`,
      produit: p.id,
      lot: null,
      numero_lot: null,
      date_alerte: dateIso(aujourdHui),
    });
  }

  // Les plus graves d'abord, puis les plus anciennes.
  return alertes.sort(
    (a, b) =>
      (a.niveau === b.niveau ? 0 : a.niveau === "CRITIQUE" ? -1 : 1) || a.date_alerte.localeCompare(b.date_alerte),
  );
}
