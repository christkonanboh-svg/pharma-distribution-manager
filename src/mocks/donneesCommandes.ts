import type { Commande, LigneCommande, Livraison, StatutCommande } from "@/api/types";
import {
  clientsInitiaux,
  lotsInitiaux,
  mouvementsInitiaux,
  produitsInitiaux,
  type MouvementStocke,
} from "./donneesStock";

/** Formes stockées : les libellés (client, produit, personnes) sont ajoutés à la lecture. */
export type LigneStockee = Omit<LigneCommande, "produit_code" | "produit_designation">;
export type CommandeStockee = Omit<Commande, "client_nom" | "cree_par_nom" | "preparateur_nom" | "lignes"> & {
  lignes: LigneStockee[];
  preparateur: string | null;
};
export interface PrelevementStocke {
  id: string;
  commande: string;
  ligne: string;
  lot: string;
  quantite: number;
}
export type LivraisonStockee = Omit<Livraison, "commande_numero" | "client_nom" | "adresse" | "livreur_nom">;

const uuid = (prefixe: string, n: number) => `00000000-0000-4000-${prefixe}-${String(n).padStart(12, "0")}`;

// Comptes de donnees.ts.
const COMMERCIAL = "00000000-0000-4000-8000-000000000002";
const MAGASIN = "00000000-0000-4000-8000-000000000004";
const LIVREUR = "00000000-0000-4000-8000-000000000006";

const produit = (code: string) => {
  const p = produitsInitiaux.find((x) => x.code === code);
  if (!p) throw new Error(`Produit ${code} absent du jeu de démo`);
  return p;
};

type Ligne = [code: string, demandee: number];

/** Dix commandes au 25 nov. 2026, une ou plusieurs par statut. */
const commandes: [numero: string, client: number, statut: StatutCommande, date: string, lignes: Ligne[], remarques?: string][] = [
  ["CMD-2026-0151", 0, "BROUILLON", "2026-11-25T08:40:00Z", [["PAR-1000", 50], ["IBU-400", 30]]],
  ["CMD-2026-0152", 4, "BROUILLON", "2026-11-24T16:10:00Z", [["SER-09", 120]], "Livrer avant le 30 novembre."],
  ["CMD-2026-0149", 1, "VALIDEE", "2026-11-24T10:05:00Z", [["AMO-500", 10], ["PAR-500", 200]]],
  ["CMD-2026-0150", 2, "VALIDEE", "2026-11-24T11:30:00Z", [["OME-020", 60], ["CIP-500", 20]]],
  ["CMD-2026-0148", 0, "EN_PREPARATION", "2026-11-23T09:15:00Z", [["PAR-1000", 80]]],
  ["CMD-2026-0147", 1, "PRETE", "2026-11-22T14:00:00Z", [["CIP-500", 40]]],
  ["CMD-2026-0146", 2, "EXPEDIEE", "2026-11-21T10:20:00Z", [["PAR-500", 100]]],
  ["CMD-2026-0145", 0, "LIVREE", "2026-11-18T09:00:00Z", [["OME-020", 60]]],
  ["CMD-2026-0144", 1, "LIVREE", "2026-11-14T15:45:00Z", [["AMO-500", 40], ["PAR-1000", 120]]],
  ["CMD-2026-0143", 4, "ANNULEE", "2026-11-12T11:00:00Z", [["IBU-400", 20]], "Annulée à la demande du client."],
];

const apresValidation = (s: StatutCommande) => s !== "BROUILLON" && s !== "ANNULEE";
const prepare = (s: StatutCommande) => s === "PRETE" || s === "EXPEDIEE" || s === "LIVREE";
const plusHeures = (iso: string, h: number) => new Date(Date.parse(iso) + h * 3_600_000).toISOString();

export const commandesInitiales: CommandeStockee[] = commandes.map(([numero, c, statut, date, lignes, remarques], i) => {
  const lignesStockees: LigneStockee[] = lignes.map(([code, demandee], j) => {
    const p = produit(code);
    return {
      id: uuid("e100", i * 10 + j + 1),
      produit: p.id,
      quantite_demandee: demandee,
      quantite_reservee: apresValidation(statut) ? demandee : 0,
      quantite_servie: prepare(statut) ? demandee : 0,
      prix_unitaire: p.prix_unitaire,
    };
  });
  return {
    id: uuid("e000", i + 1),
    numero,
    client: clientsInitiaux[c]?.id ?? "",
    date_commande: date,
    statut,
    montant_total: lignesStockees.reduce((t, l) => t + l.quantite_demandee * l.prix_unitaire, 0),
    remarques: remarques ?? "",
    lignes: lignesStockees,
    cree_par: COMMERCIAL,
    date_validation: apresValidation(statut) ? plusHeures(date, 2) : null,
    preparateur: statut === "EN_PREPARATION" || prepare(statut) ? MAGASIN : null,
  };
});

const commandeDe = (numero: string) => commandesInitiales.find((c) => c.numero === numero);

export const livraisonsInitiales: LivraisonStockee[] = (
  [
    ["CMD-2026-0146", "EN_COURS", "2026-11-25T07:30:00Z", null, ""],
    ["CMD-2026-0145", "LIVREE", "2026-11-19T08:00:00Z", "2026-11-19T11:20:00Z", "Reçu par Dr Yao Kouassi."],
    ["CMD-2026-0144", "LIVREE", "2026-11-15T08:10:00Z", "2026-11-15T10:05:00Z", ""],
  ] as const
).map(([numero, statut, depart, livree, remarques], i) => ({
  id: uuid("f000", i + 1),
  commande: commandeDe(numero)?.id ?? "",
  statut,
  livreur: LIVREUR,
  date_depart: depart,
  date_livraison: livree,
  remarques,
}));

/* ---------- Historique : chaque sortie de démo vient d'une commande livrée ---------- */

/**
 * Les sorties de stock du jeu de démo (donneesStock.ts) deviennent des commandes
 * livrées, avec leurs prélèvements et leur livraison. La chaîne lot → commande →
 * client est ainsi complète, ce qu'exigent la traçabilité et le rappel (RG-08).
 */
const sorties = mouvementsInitiaux
  .filter((m) => m.type === "SORTIE")
  .sort((a, b) => a.date_mouvement.localeCompare(b.date_mouvement));

const clientsActifs = clientsInitiaux.filter((c) => c.actif);
const compteurs = new Map<string, number>();

const historique = sorties.map((m, i) => {
  const lot = lotsInitiaux.find((l) => l.id === m.lot);
  const p = produitsInitiaux.find((x) => x.id === lot?.produit);
  const annee = m.date_mouvement.slice(0, 4);
  const rang = (compteurs.get(annee) ?? 0) + 1;
  compteurs.set(annee, rang);
  const numero = `CMD-${annee}-${String(rang).padStart(4, "0")}`;
  const prix = p?.prix_unitaire ?? 0;
  const ligne: LigneStockee = {
    id: uuid("e200", i + 1),
    produit: p?.id ?? "",
    quantite_demandee: m.quantite,
    quantite_reservee: m.quantite,
    quantite_servie: m.quantite,
    prix_unitaire: prix,
  };
  const commande: CommandeStockee = {
    id: uuid("e300", i + 1),
    numero,
    client: clientsActifs[i % clientsActifs.length]?.id ?? "",
    date_commande: plusHeures(m.date_mouvement, -26),
    statut: "LIVREE",
    montant_total: m.quantite * prix,
    remarques: "",
    lignes: [ligne],
    cree_par: COMMERCIAL,
    date_validation: plusHeures(m.date_mouvement, -24),
    preparateur: MAGASIN,
  };
  const prelevement: PrelevementStocke = {
    id: uuid("e400", i + 1),
    commande: commande.id,
    ligne: ligne.id,
    lot: m.lot,
    quantite: m.quantite,
  };
  const livraison: LivraisonStockee = {
    id: uuid("f100", i + 1),
    commande: commande.id,
    statut: "LIVREE",
    livreur: LIVREUR,
    date_depart: plusHeures(m.date_mouvement, 2),
    date_livraison: plusHeures(m.date_mouvement, 5),
    remarques: "",
  };
  return { mouvement: m.id, commande, prelevement, livraison };
});

/** Commandes de la phase 3 suivies de l'historique livré. */
export const commandesDemo: CommandeStockee[] = [...commandesInitiales, ...historique.map((h) => h.commande)];
export const livraisonsDemo: LivraisonStockee[] = [...livraisonsInitiales, ...historique.map((h) => h.livraison)];
export const prelevementsInitiaux: PrelevementStocke[] = historique.map((h) => h.prelevement);

/** Mouvements de démo dont chaque sortie cite le numéro de sa commande. */
export const mouvementsDemo: MouvementStocke[] = mouvementsInitiaux.map((m) => {
  const h = historique.find((x) => x.mouvement === m.id);
  return h ? { ...m, reference: h.commande.numero } : m;
});
