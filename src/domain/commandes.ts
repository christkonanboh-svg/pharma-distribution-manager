import type { Tone } from "@/components/ui/Badge";
import type { StatutCommande } from "./statuts";

/* ---------- Cycle de vie (RG-07, diagramme 08) ---------- */

/** Passages autorisés : les statuts avancent, l'annulation n'est possible qu'avant la préparation. */
const suivants: Record<StatutCommande, readonly StatutCommande[]> = {
  BROUILLON: ["VALIDEE", "ANNULEE"],
  VALIDEE: ["EN_PREPARATION", "ANNULEE"],
  EN_PREPARATION: ["PRETE"],
  PRETE: ["EXPEDIEE"],
  EXPEDIEE: ["LIVREE"],
  LIVREE: [],
  ANNULEE: [],
};

export function peutPasser(de: StatutCommande, vers: StatutCommande): boolean {
  return suivants[de].includes(vers);
}

/** Étapes affichées dans le suivi d'une commande (l'annulation est à part). */
export const etapesCommande: readonly StatutCommande[] = [
  "BROUILLON",
  "VALIDEE",
  "EN_PREPARATION",
  "PRETE",
  "EXPEDIEE",
  "LIVREE",
];

/** Le stock d'une commande est réservé de la validation jusqu'à la fin de la préparation (RG-05). */
export function reserveLeStock(statut: StatutCommande): boolean {
  return statut === "VALIDEE" || statut === "EN_PREPARATION";
}

/* ---------- Livraison ---------- */

export type StatutLivraison = "EN_ATTENTE" | "EN_COURS" | "LIVREE" | "RETOURNEE";

export const statutLivraison: Record<StatutLivraison, { label: string; tone: Tone }> = {
  EN_ATTENTE: { label: "En attente", tone: "slate" },
  EN_COURS: { label: "En cours", tone: "indigo" },
  LIVREE: { label: "Livrée", tone: "green" },
  RETOURNEE: { label: "Retournée", tone: "rose" },
};

/* ---------- Prélèvement FEFO (RG-01, diagramme 10) ---------- */

export interface LotEligible {
  id: string;
  date_peremption: string;
  disponible: number;
}

export interface Prelevement {
  lot: string;
  quantite: number;
}

/**
 * Sert une quantité en commençant par le lot qui périme le plus tôt. Les lots
 * reçus doivent déjà être vendables (ni périmés, ni en quarantaine, ni retirés).
 * Ce qui ne peut pas être servi devient un reliquat (F-13).
 */
export function prelever(
  lots: readonly LotEligible[],
  quantite: number,
): { prelevements: Prelevement[]; reliquat: number } {
  const tries = [...lots]
    .filter((l) => l.disponible > 0)
    .sort((a, b) => a.date_peremption.localeCompare(b.date_peremption) || a.id.localeCompare(b.id));
  const prelevements: Prelevement[] = [];
  let reste = quantite;
  for (const lot of tries) {
    if (reste <= 0) break;
    const pris = Math.min(lot.disponible, reste);
    prelevements.push({ lot: lot.id, quantite: pris });
    reste -= pris;
  }
  return { prelevements, reliquat: Math.max(0, reste) };
}

/* ---------- Saisie d'une commande (F-09) ---------- */

export interface SaisieLigne {
  produit: string;
  quantite: string;
}

export interface ErreursCommande {
  client?: string;
  lignes?: string;
  /** Erreur par ligne, à l'index de la ligne. */
  parLigne?: Record<number, string>;
}

export function validerCommande(client: string, lignes: readonly SaisieLigne[]): ErreursCommande {
  const e: ErreursCommande = {};
  if (!client) e.client = "Choisissez le client.";
  if (lignes.length === 0) e.lignes = "Ajoutez au moins un produit.";
  const parLigne: Record<number, string> = {};
  const vus = new Set<string>();
  lignes.forEach((l, i) => {
    if (!l.produit) parLigne[i] = "Choisissez un produit.";
    else if (vus.has(l.produit)) parLigne[i] = "Produit déjà présent dans la commande.";
    else if (!/^\d+$/.test(l.quantite.trim()) || Number(l.quantite) < 1) parLigne[i] = "Quantité entière, 1 ou plus.";
    vus.add(l.produit);
  });
  if (Object.keys(parLigne).length > 0) e.parLigne = parLigne;
  return e;
}

export function aDesErreurs(e: ErreursCommande): boolean {
  return Boolean(e.client || e.lignes || e.parLigne);
}
