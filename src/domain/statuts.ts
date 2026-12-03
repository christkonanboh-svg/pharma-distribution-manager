import type { Tone } from "@/components/ui/Badge";
import { joursRestants } from "@/lib/format";

/** Énumérations reprises du diagramme de classes (diagrammes-uml/02_classes.png). */
export type StatutCommande =
  | "BROUILLON"
  | "VALIDEE"
  | "EN_PREPARATION"
  | "PRETE"
  | "EXPEDIEE"
  | "LIVREE"
  | "ANNULEE";

export type StatutLot = "DISPONIBLE" | "QUARANTAINE" | "PERIME" | "RETIRE";

export const statutCommande: Record<StatutCommande, { label: string; tone: Tone }> = {
  BROUILLON: { label: "Brouillon", tone: "slate" },
  VALIDEE: { label: "Validée", tone: "blue" },
  EN_PREPARATION: { label: "En préparation", tone: "violet" },
  PRETE: { label: "Prête", tone: "teal" },
  EXPEDIEE: { label: "Expédiée", tone: "indigo" },
  LIVREE: { label: "Livrée", tone: "green" },
  ANNULEE: { label: "Annulée", tone: "rose" },
};

export const statutLot: Record<StatutLot, { label: string; tone: Tone }> = {
  DISPONIBLE: { label: "Disponible", tone: "green" },
  QUARANTAINE: { label: "Quarantaine", tone: "amber" },
  PERIME: { label: "Périmé", tone: "rose" },
  RETIRE: { label: "Retiré", tone: "slate" },
};

/**
 * RG-02 / RG-03 : périmé si la date est dépassée, « à surveiller » sous le seuil
 * paramétré (en jours), conforme sinon.
 */
export function etatPeremption(datePeremption: string, seuilJours: number, aujourdHui?: Date) {
  const jours = joursRestants(datePeremption, aujourdHui);
  if (jours < 0) return { jours, label: "Périmé", tone: "rose" as Tone };
  if (jours < seuilJours) return { jours, label: "À surveiller", tone: "amber" as Tone };
  return { jours, label: "Conforme", tone: "green" as Tone };
}
