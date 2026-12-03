import { joursRestants } from "@/lib/format";

/**
 * Règles de saisie des référentiels et de la réception, communes au formulaire
 * et au faux serveur. Les saisies sont en texte, comme les champs du formulaire.
 */

type Erreurs<S> = Partial<Record<keyof S, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TELEPHONE = /^\+?[0-9 ]{8,20}$/;
const CODE = /^[A-Z0-9][A-Z0-9-]{1,19}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function entier(valeur: string, { min = 0 } = {}): number | null {
  if (!/^\d+$/.test(valeur.trim())) return null;
  const n = Number(valeur.trim());
  return Number.isSafeInteger(n) && n >= min ? n : null;
}

function longueur(valeur: string, max: number, requis: string | null): string | undefined {
  const v = valeur.trim();
  if (!v) return requis ?? undefined;
  if (v.length > max) return `${max} caractères au plus.`;
  return undefined;
}

/* ---------- Produit (F-05) ---------- */

export interface SaisieProduit {
  code: string;
  designation: string;
  forme: string;
  dosage: string;
  categorie: string;
  prix_unitaire: string;
  seuil_stock_minimal: string;
}

export function validerProduit(s: SaisieProduit): Erreurs<SaisieProduit> {
  const e: Erreurs<SaisieProduit> = {};
  const code = s.code.trim().toUpperCase();
  if (!code) e.code = "Indiquez un code.";
  else if (!CODE.test(code)) e.code = "Majuscules, chiffres et tirets (ex. PAR-1000).";
  e.designation = longueur(s.designation, 120, "Indiquez la désignation.");
  e.forme = longueur(s.forme, 40, "Indiquez la forme (comprimé, gélule…).");
  e.dosage = longueur(s.dosage, 40, null);
  e.categorie = longueur(s.categorie, 40, "Indiquez une catégorie.");
  if (entier(s.prix_unitaire) === null) e.prix_unitaire = "Montant entier en FCFA.";
  if (entier(s.seuil_stock_minimal) === null) e.seuil_stock_minimal = "Nombre entier, 0 ou plus.";
  return nettoyer(e);
}

/* ---------- Fournisseur (F-07) ---------- */

export interface SaisieFournisseur {
  nom: string;
  contact: string;
  telephone: string;
  email: string;
  adresse: string;
}

export function validerFournisseur(s: SaisieFournisseur): Erreurs<SaisieFournisseur> {
  const e: Erreurs<SaisieFournisseur> = {};
  e.nom = longueur(s.nom, 80, "Indiquez le nom.");
  e.contact = longueur(s.contact, 80, null);
  if (!s.telephone.trim()) e.telephone = "Indiquez un téléphone.";
  else if (!TELEPHONE.test(s.telephone.trim())) e.telephone = "Numéro invalide (ex. +225 27 21 75 00 00).";
  if (s.email.trim() && !EMAIL.test(s.email.trim())) e.email = "Adresse e-mail invalide.";
  e.adresse = longueur(s.adresse, 160, null);
  return nettoyer(e);
}

/* ---------- Client (F-06) ---------- */

export interface SaisieClient extends SaisieFournisseur {
  type: string;
}

export function validerClient(s: SaisieClient): Erreurs<SaisieClient> {
  const e: Erreurs<SaisieClient> = { ...validerFournisseur(s) };
  if (s.type !== "PHARMACIE" && s.type !== "STRUCTURE_SANTE") e.type = "Choisissez un type.";
  if (!s.adresse.trim()) e.adresse = "Indiquez l’adresse de livraison.";
  return nettoyer(e);
}

/* ---------- Réception d'un lot (F-15, RG-09) ---------- */

export interface SaisieReception {
  produit: string;
  fournisseur: string;
  numero_lot: string;
  date_fabrication: string;
  date_peremption: string;
  quantite_recue: string;
  emplacement: string;
}

export function validerReception(s: SaisieReception, aujourdHui?: Date): Erreurs<SaisieReception> {
  const e: Erreurs<SaisieReception> = {};
  if (!s.produit) e.produit = "Choisissez le produit reçu.";
  if (!s.fournisseur) e.fournisseur = "Choisissez le fournisseur.";

  // RG-09 : pas de lot sans numéro de lot ni date de péremption.
  const numero = s.numero_lot.trim();
  if (!numero) e.numero_lot = "Le numéro de lot est obligatoire.";
  else if (numero.length > 30) e.numero_lot = "30 caractères au plus.";

  if (!DATE.test(s.date_peremption)) e.date_peremption = "La date de péremption est obligatoire.";
  else if (joursRestants(s.date_peremption, aujourdHui) < 0) e.date_peremption = "Lot déjà périmé : réception refusée.";

  if (s.date_fabrication) {
    if (!DATE.test(s.date_fabrication)) e.date_fabrication = "Date invalide.";
    else if (joursRestants(s.date_fabrication, aujourdHui) > 0) e.date_fabrication = "Ne peut pas être dans le futur.";
    else if (DATE.test(s.date_peremption) && s.date_fabrication >= s.date_peremption)
      e.date_fabrication = "Doit précéder la date de péremption.";
  }

  if (entier(s.quantite_recue, { min: 1 }) === null) e.quantite_recue = "Quantité entière, 1 ou plus.";
  e.emplacement = longueur(s.emplacement, 20, null);
  return nettoyer(e);
}

function nettoyer<T extends object>(e: T): T {
  for (const cle of Object.keys(e) as (keyof T)[]) if (e[cle] === undefined) delete e[cle];
  return e;
}
