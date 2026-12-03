import type { Tone } from "@/components/ui/Badge";
import { joursRestants } from "@/lib/format";
import type { StatutLot } from "./statuts";

/** Délai d'alerte de péremption (RG-03). Deviendra un `Parametre` réglable en phase 5. */
export const SEUIL_PEREMPTION_JOURS = 90;

/* ---------- État du stock d'un produit (RG-04) ---------- */

export type EtatStock = "EN_STOCK" | "SOUS_SEUIL" | "RUPTURE";

export const etatStockInfo: Record<EtatStock, { label: string; tone: Tone }> = {
  EN_STOCK: { label: "En stock", tone: "green" },
  SOUS_SEUIL: { label: "Stock bas", tone: "amber" },
  RUPTURE: { label: "En rupture", tone: "rose" },
};

/** Même état, dit au client : il voit une tendance, jamais la quantité exacte. */
export const disponibiliteClientInfo: Record<EtatStock, { label: string; tone: Tone }> = {
  EN_STOCK: { label: "Disponible", tone: "green" },
  SOUS_SEUIL: { label: "Stock limité", tone: "amber" },
  RUPTURE: { label: "En rupture", tone: "rose" },
};

export function etatStock(disponible: number, seuil: number): EtatStock {
  if (disponible <= 0) return "RUPTURE";
  if (disponible < seuil) return "SOUS_SEUIL";
  return "EN_STOCK";
}

/* ---------- Péremption (RG-02, RG-03) ---------- */

export type CodePeremption = "CONFORME" | "A_SURVEILLER" | "PERIME";

export const peremptionInfo: Record<CodePeremption, { label: string; tone: Tone }> = {
  CONFORME: { label: "Conforme", tone: "green" },
  A_SURVEILLER: { label: "À surveiller", tone: "amber" },
  PERIME: { label: "Périmé", tone: "rose" },
};

/** Le jour même de la péremption, le lot est encore valide. */
export function codePeremption(
  datePeremption: string,
  seuilJours = SEUIL_PEREMPTION_JOURS,
  aujourdHui?: Date,
): CodePeremption {
  const jours = joursRestants(datePeremption, aujourdHui);
  if (jours < 0) return "PERIME";
  if (jours < seuilJours) return "A_SURVEILLER";
  return "CONFORME";
}

/** RG-02 : un lot dont la date est dépassée est automatiquement périmé. */
export function statutEffectif(statut: StatutLot, datePeremption: string, aujourdHui?: Date): StatutLot {
  if (statut === "DISPONIBLE" && joursRestants(datePeremption, aujourdHui) < 0) return "PERIME";
  return statut;
}

/** RG-05 : seuls comptent les lots disponibles et non périmés (quarantaine et retrait exclus). */
export function lotVendable(statut: StatutLot, datePeremption: string, aujourdHui?: Date): boolean {
  return statutEffectif(statut, datePeremption, aujourdHui) === "DISPONIBLE";
}

/* ---------- Mouvements (RG-06) ---------- */

export type TypeMouvement = "ENTREE" | "SORTIE" | "AJUSTEMENT" | "RETOUR" | "RETRAIT";

export const typeMouvementInfo: Record<TypeMouvement, { label: string; tone: Tone }> = {
  ENTREE: { label: "Entrée", tone: "green" },
  SORTIE: { label: "Sortie", tone: "blue" },
  AJUSTEMENT: { label: "Ajustement", tone: "amber" },
  RETOUR: { label: "Retour", tone: "teal" },
  RETRAIT: { label: "Retrait", tone: "violet" },
};

/** Effet d'un mouvement sur la quantité du lot. Un ajustement porte son propre signe. */
export function effetMouvement(type: TypeMouvement, quantite: number): number {
  if (type === "ENTREE" || type === "RETOUR") return Math.abs(quantite);
  if (type === "SORTIE" || type === "RETRAIT") return -Math.abs(quantite);
  return quantite;
}

export function quantiteRestante(mouvements: readonly { type: TypeMouvement; quantite: number }[]): number {
  return Math.max(0, mouvements.reduce((total, m) => total + effetMouvement(m.type, m.quantite), 0));
}
