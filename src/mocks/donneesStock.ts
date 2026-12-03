import type { Client, Fournisseur, MouvementStock, Produit } from "@/api/types";
import type { StatutLot } from "@/domain/statuts";

/** Formes stockées par le faux serveur ; les champs calculés sont ajoutés à la lecture. */
export type ProduitStocke = Omit<Produit, "stock_disponible" | "etat_stock">;
export type FournisseurStocke = Fournisseur;
export type ClientStocke = Client;
export interface LotStocke {
  id: string;
  numero_lot: string;
  produit: string;
  fournisseur: string;
  date_fabrication: string | null;
  date_peremption: string;
  quantite_recue: number;
  statut: StatutLot;
  emplacement: string;
  date_reception: string;
}
export type MouvementStocke = Omit<MouvementStock, "utilisateur_nom">;

const uuid = (prefixe: string, n: number) => `00000000-0000-4000-${prefixe}-${String(n).padStart(12, "0")}`;

// Comptes de donnees.ts : Moussa Diabaté (magasin) et Dr Patrick Koffi (pharmacien).
const MAGASIN = "00000000-0000-4000-8000-000000000004";
const PHARMACIEN = "00000000-0000-4000-8000-000000000003";

/* ---------- Fournisseurs (REFERENCE_SUPPLIERS de core/data.py) ---------- */

export const fournisseursInitiaux: FournisseurStocke[] = [
  ["Laborex CI", "Mariam Ouattara", "+225 27 21 75 00 00", "commandes@laborex.ci", "Zone 4, Marcory, Abidjan"],
  ["COPHARMA", "Jean-Marc Kouadio", "+225 27 22 40 18 20", "ventes@copharma.ci", "Boulevard VGE, Treichville, Abidjan"],
  ["Ubipharm", "Fatou Diallo", "+225 27 20 31 44 08", "ci@ubipharm.com", "Rue du Commerce, Plateau, Abidjan"],
  ["TEDIS Pharma", "Serge N'Guessan", "+225 27 23 45 90 12", "abidjan@tedispharma.com", "Zone industrielle, Yopougon, Abidjan"],
].map(([nom, contact, telephone, email, adresse], i) => ({
  id: uuid("9000", i + 1),
  code: `FOU-${String(i + 1).padStart(3, "0")}`,
  nom: nom ?? "",
  contact: contact ?? "",
  telephone: telephone ?? "",
  email: email ?? "",
  adresse: adresse ?? "",
  actif: true,
}));

const F = fournisseursInitiaux.map((f) => f.id);

/* ---------- Produits (REFERENCE_PRODUCTS de core/data.py) ---------- */

export const produitsInitiaux: ProduitStocke[] = (
  [
    ["PAR-1000", "Doliprane 1000 mg", "Comprimé", "1000 mg", "Antalgique", 1850, 100],
    ["AMO-500", "Amoxicilline 500 mg", "Gélule", "500 mg", "Antibiotique", 3200, 50],
    ["OME-020", "Oméprazole 20 mg", "Gélule", "20 mg", "Gastro-entérologie", 2750, 80],
    ["ART-020", "Artéméther/Luméfantrine", "Comprimé", "20/120 mg", "Antipaludique", 4900, 60],
    ["PAR-500", "Paracétamol 500 mg", "Comprimé", "500 mg", "Antalgique", 950, 150],
    ["IBU-400", "Ibuprofène 400 mg", "Comprimé", "400 mg", "Anti-inflammatoire", 1500, 90],
    ["CIP-500", "Ciprofloxacine 500 mg", "Comprimé", "500 mg", "Antibiotique", 2400, 40],
    ["SER-09", "Sérum physiologique 0,9 %", "Ampoule", "10 ml", "Solution", 450, 200],
  ] as const
).map(([code, designation, forme, dosage, categorie, prix_unitaire, seuil_stock_minimal], i) => ({
  id: uuid("a000", i + 1),
  code,
  designation,
  forme,
  dosage,
  categorie,
  prix_unitaire,
  seuil_stock_minimal,
  actif: true,
}));

const P = produitsInitiaux.map((p) => p.id);

/* ---------- Clients (REFERENCE_CLIENTS et DEMO_ACCOUNTS de core/data.py) ---------- */

export const clientsInitiaux: ClientStocke[] = (
  [
    ["Pharmacie du Plateau", "PHARMACIE", "Dr Yao Kouassi", "+225 07 08 45 12 90", "contact@pharmacie-plateau.ci", "Boulevard Lagunaire, Plateau, Abidjan", true],
    ["CHU de Treichville", "STRUCTURE_SANTE", "Dr Aminata Bakayoko", "+225 27 22 44 90 10", "pharmacie@chu-treichville.ci", "Boulevard de Marseille, Treichville, Abidjan", true],
    ["Clinique La Providence", "STRUCTURE_SANTE", "Dr Konan Brou", "+225 27 22 48 31 00", "pharmacie@laprovidence.ci", "Rue des Jardins, Cocody, Abidjan", true],
    ["Pharmacie Sainte-Marie", "PHARMACIE", "Mme Adjoua Koffi", "+225 27 21 26 70 44", "saintemarie@pharma.ci", "Boulevard VGE, Marcory, Abidjan", false],
    ["Pharmacie Les Palmiers", "PHARMACIE", "M. Koffi N'Guessan", "+225 27 21 33 12 40", "lespalmiers@pharma.ci", "Avenue des Palmiers, Abobo, Abidjan", true],
  ] as const
).map(([nom, type, contact, telephone, email, adresse, actif], i) => ({
  id: uuid("b000", i + 1),
  code: `CLI-${String(i + 1).padStart(4, "0")}`,
  nom,
  type,
  contact,
  telephone,
  email,
  adresse,
  actif,
}));

/* ---------- Lots et mouvements ---------- */

type LigneLot = [
  numero: string,
  produit: number,
  fournisseur: number,
  fabrication: string,
  peremption: string,
  recue: number,
  emplacement: string,
  reception: string,
  statut: StatutLot,
  sorties: number,
  ajustement?: number,
  retrait?: number,
];

/** Situation au 25 nov. 2026 : un lot à surveiller, un périmé, une quarantaine, un retrait. */
const lignes: LigneLot[] = [
  ["LOT-2026-A184", 0, 0, "2024-12-07", "2026-12-07", 300, "A-12", "2025-01-15T08:30:00Z", "DISPONIBLE", 258],
  ["LOT-2027-B310", 0, 0, "2025-09-30", "2027-09-30", 400, "A-12", "2025-10-20T09:00:00Z", "DISPONIBLE", 202],
  ["LOT-2026-C041", 1, 1, "2024-11-20", "2026-11-20", 120, "B-04", "2025-01-08T10:00:00Z", "DISPONIBLE", 98],
  ["LOT-2027-C112", 1, 1, "2025-06-15", "2027-06-15", 60, "B-04", "2025-07-02T08:15:00Z", "DISPONIBLE", 42],
  ["LOT-2028-D007", 2, 2, "2026-03-31", "2028-03-31", 600, "A-07", "2026-04-14T09:30:00Z", "DISPONIBLE", 60],
  ["LOT-2026-K019", 3, 2, "2025-05-31", "2027-05-31", 210, "C-02", "2026-11-10T16:12:00Z", "QUARANTAINE", 0],
  ["LOT-2027-G015", 4, 0, "2025-08-31", "2027-08-31", 1200, "A-09", "2026-11-10T10:04:00Z", "DISPONIBLE", 180],
  ["LOT-2027-H077", 5, 1, "2025-01-31", "2027-01-31", 100, "B-11", "2025-02-20T11:00:00Z", "DISPONIBLE", 21, -4],
  ["LOT-2027-J204", 6, 3, "2025-10-31", "2027-10-31", 200, "B-07", "2025-11-18T08:00:00Z", "DISPONIBLE", 40],
  ["LOT-2026-F032", 7, 3, "2024-10-31", "2026-10-31", 50, "C-02", "2024-11-25T09:00:00Z", "RETIRE", 32, undefined, 18],
  ["LOT-2027-E021", 7, 3, "2025-04-30", "2027-04-30", 120, "C-03", "2026-11-11T08:45:00Z", "DISPONIBLE", 32],
];

export const lotsInitiaux: LotStocke[] = lignes.map(
  ([numero_lot, p, f, date_fabrication, date_peremption, quantite_recue, emplacement, date_reception, statut], i) => ({
    id: uuid("c000", i + 1),
    numero_lot,
    produit: P[p] ?? "",
    fournisseur: F[f] ?? "",
    date_fabrication,
    date_peremption,
    quantite_recue,
    statut,
    emplacement,
    date_reception,
  }),
);

export const mouvementsInitiaux: MouvementStocke[] = lignes.flatMap(
  ([numero, , f, , , recue, , reception, , sorties, ajustement, retrait], i) => {
    const lot = lotsInitiaux[i]?.id ?? "";
    // Aucun mouvement de démo n'est postérieur au 24 nov. 2026.
    const jour = (decalage: number) =>
      new Date(Math.min(Date.parse(reception) + decalage * 86_400_000, Date.parse("2026-11-24T09:00:00Z"))).toISOString();
    const liste: MouvementStocke[] = [
      {
        id: uuid("d000", i * 10 + 1),
        lot,
        date_mouvement: reception,
        type: "ENTREE",
        quantite: recue,
        motif: `Réception ${fournisseursInitiaux[f]?.nom ?? ""}`,
        reference: numero,
        utilisateur: MAGASIN,
      },
    ];
    if (sorties > 0) {
      liste.push({
        id: uuid("d000", i * 10 + 2),
        lot,
        date_mouvement: jour(20),
        type: "SORTIE",
        quantite: sorties,
        motif: "Préparation de commandes",
        reference: `CMD-2026-0${140 + i}`,
        utilisateur: MAGASIN,
      });
    }
    if (ajustement) {
      liste.push({
        id: uuid("d000", i * 10 + 3),
        lot,
        date_mouvement: jour(40),
        type: "AJUSTEMENT",
        quantite: ajustement,
        motif: "Inventaire : casse constatée",
        reference: "INV-2026-03",
        utilisateur: MAGASIN,
      });
    }
    if (retrait) {
      liste.push({
        id: uuid("d000", i * 10 + 4),
        lot,
        date_mouvement: "2026-11-01T08:10:00Z",
        type: "RETRAIT",
        quantite: retrait,
        motif: "Lot périmé : destruction",
        reference: numero,
        utilisateur: PHARMACIEN,
      });
    }
    return liste;
  },
);
