import { delay, http, HttpResponse } from "msw";
import type {
  ChangementStatutLot,
  Client,
  ClientSaisie,
  InventaireSaisie,
  Fournisseur,
  FournisseurSaisie,
  Lot,
  MouvementStock,
  Produit,
  ProduitSaisie,
  ReceptionSaisie,
} from "@/api/types";
import { reserveLeStock } from "@/domain/commandes";
import { codePeremption, etatStock, lotVendable, quantiteRestante, statutEffectif } from "@/domain/stock";
import { validerClient, validerFournisseur, validerProduit, validerReception } from "@/domain/validationReferentiels";
import { base } from "./base";
import type { LotStocke, ProduitStocke } from "./donneesStock";
import {
  authentifierPersonnel,
  autoriser,
  corpsJson,
  correspond,
  erreur,
  erreursChamps,
  horloge,
  page,
} from "./outils";

/**
 * Référentiels (F-05 à F-08), lots et réception (F-15 à F-18).
 * Lecture : tout le personnel. Écriture : selon la table des droits (RG-10).
 * Les quantités et statuts sont recalculés à chaque lecture, jamais stockés.
 */

const texte = (v: unknown) => (v === undefined || v === null ? "" : String(v));
const params = (request: Request) => new URL(request.url).searchParams;
const booleen = (v: string | null) => (v === "true" ? true : v === "false" ? false : undefined);

/* ---------- Calculs de lecture ---------- */

export function quantiteLot(lotId: string): number {
  return quantiteRestante(base.donnees().mouvements.filter((m) => m.lot === lotId));
}

/** Lots vendables d'un produit (RG-02, RG-05) avec leur quantité restante. */
export function lotsVendables(produitId: string) {
  const aujourdHui = horloge.maintenant();
  return base
    .donnees()
    .lots.filter((l) => l.produit === produitId && lotVendable(l.statut, l.date_peremption, aujourdHui))
    .map((l) => ({ ...l, disponible: quantiteLot(l.id) }));
}

/** Quantités réservées par les commandes validées et pas encore préparées. */
export function stockReserve(produitId: string, saufCommande?: string): number {
  return base
    .donnees()
    .commandes.filter((c) => reserveLeStock(c.statut) && c.id !== saufCommande)
    .flatMap((c) => c.lignes)
    .filter((l) => l.produit === produitId)
    .reduce((total, l) => total + l.quantite_reservee, 0);
}

/** RG-05 : lots vendables moins les réservations. */
export function stockDisponible(produitId: string, saufCommande?: string): number {
  const vendable = lotsVendables(produitId).reduce((total, l) => total + l.disponible, 0);
  return Math.max(0, vendable - stockReserve(produitId, saufCommande));
}

export function publierProduit(p: ProduitStocke): Produit {
  const stock_disponible = stockDisponible(p.id);
  return { ...p, stock_disponible, etat_stock: etatStock(stock_disponible, p.seuil_stock_minimal) };
}

export function publierLot(l: LotStocke): Lot {
  const { produits, fournisseurs } = base.donnees();
  const produit = produits.find((p) => p.id === l.produit);
  return {
    ...l,
    produit_code: produit?.code ?? "",
    produit_designation: produit?.designation ?? "",
    fournisseur_nom: fournisseurs.find((f) => f.id === l.fournisseur)?.nom ?? "",
    quantite_disponible: quantiteLot(l.id),
    statut: statutEffectif(l.statut, l.date_peremption, horloge.maintenant()),
  };
}

function prochainCode(prefixe: string, codes: string[], chiffres: number): string {
  const max = codes.reduce((m, c) => Math.max(m, Number(c.slice(prefixe.length)) || 0), 0);
  return `${prefixe}${String(max + 1).padStart(chiffres, "0")}`;
}

/* ---------- Produits ---------- */

function saisieProduit(corps: Partial<ProduitSaisie>, base_?: ProduitStocke) {
  const champ = <K extends keyof ProduitSaisie>(k: K) => texte(corps[k] ?? base_?.[k]);
  return {
    code: champ("code").trim().toUpperCase(),
    designation: champ("designation"),
    forme: champ("forme"),
    dosage: champ("dosage"),
    categorie: champ("categorie"),
    prix_unitaire: champ("prix_unitaire"),
    seuil_stock_minimal: champ("seuil_stock_minimal"),
  };
}

const handlersProduits = [
  http.get("*/api/produits/categories", ({ request }) => {
    const moi = authentifierPersonnel(request);
    if (moi instanceof Response) return moi;
    const categories = [...new Set(base.donnees().produits.map((p) => p.categorie))];
    return HttpResponse.json(categories.sort((a, b) => a.localeCompare(b, "fr")));
  }),

  http.get("*/api/produits", async ({ request }) => {
    await delay();
    const moi = authentifierPersonnel(request);
    if (moi instanceof Response) return moi;
    const q = params(request);
    const actif = booleen(q.get("actif"));
    const results = base
      .donnees()
      .produits.filter((p) => actif === undefined || p.actif === actif)
      .filter((p) => !q.get("categorie") || p.categorie === q.get("categorie"))
      .filter((p) => correspond(q.get("search") ?? "", p.code, p.designation, p.categorie))
      .map(publierProduit)
      .filter((p) => !q.get("etat") || p.etat_stock === q.get("etat"))
      .sort((a, b) => a.designation.localeCompare(b.designation, "fr"));
    return HttpResponse.json(page(results));
  }),

  http.post("*/api/produits", async ({ request }) => {
    await delay();
    const moi = autoriser(request, "referentiels.gerer");
    if (moi instanceof Response) return moi;
    const s = saisieProduit(await corpsJson<ProduitSaisie>(request));
    const erreurs: Record<string, string> = { ...validerProduit(s) };
    if (!erreurs.code && base.donnees().produits.some((p) => p.code === s.code)) erreurs.code = "Ce code existe déjà.";
    if (Object.keys(erreurs).length > 0) return erreursChamps(erreurs);
    const produit: ProduitStocke = {
      id: crypto.randomUUID(),
      code: s.code,
      designation: s.designation.trim(),
      forme: s.forme.trim(),
      dosage: s.dosage.trim(),
      categorie: s.categorie.trim(),
      prix_unitaire: Number(s.prix_unitaire),
      seuil_stock_minimal: Number(s.seuil_stock_minimal),
      actif: true,
    };
    base.donnees().produits.push(produit);
    base.sauver();
    return HttpResponse.json(publierProduit(produit), { status: 201 });
  }),

  http.patch("*/api/produits/:id", async ({ request, params: p }) => {
    await delay();
    const moi = autoriser(request, "referentiels.gerer");
    if (moi instanceof Response) return moi;
    const cible = base.donnees().produits.find((x) => x.id === String(p.id));
    if (!cible) return erreur(404, "Produit introuvable.");
    const corps = await corpsJson<ProduitSaisie & { actif: boolean }>(request);
    const s = saisieProduit(corps, cible);
    const erreurs: Record<string, string> = { ...validerProduit(s) };
    if (!erreurs.code && base.donnees().produits.some((x) => x.code === s.code && x.id !== cible.id)) {
      erreurs.code = "Ce code existe déjà.";
    }
    if (Object.keys(erreurs).length > 0) return erreursChamps(erreurs);
    Object.assign(cible, {
      code: s.code,
      designation: s.designation.trim(),
      forme: s.forme.trim(),
      dosage: s.dosage.trim(),
      categorie: s.categorie.trim(),
      prix_unitaire: Number(s.prix_unitaire),
      seuil_stock_minimal: Number(s.seuil_stock_minimal),
      actif: typeof corps.actif === "boolean" ? corps.actif : cible.actif,
    });
    base.sauver();
    return HttpResponse.json(publierProduit(cible));
  }),
];

/* ---------- Fournisseurs ---------- */

function saisieTiers<S extends FournisseurSaisie>(corps: Partial<S>, actuel?: Partial<S>) {
  const champ = (k: keyof FournisseurSaisie) => texte(corps[k] ?? actuel?.[k]).trim();
  return {
    nom: champ("nom"),
    contact: champ("contact"),
    telephone: champ("telephone"),
    email: champ("email").toLowerCase(),
    adresse: champ("adresse"),
  };
}

const handlersFournisseurs = [
  http.get("*/api/fournisseurs", async ({ request }) => {
    await delay();
    const moi = authentifierPersonnel(request);
    if (moi instanceof Response) return moi;
    const q = params(request);
    const actif = booleen(q.get("actif"));
    const results = base
      .donnees()
      .fournisseurs.filter((f) => actif === undefined || f.actif === actif)
      .filter((f) => correspond(q.get("search") ?? "", f.code, f.nom, f.contact, f.email))
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    return HttpResponse.json(page(results));
  }),

  http.post("*/api/fournisseurs", async ({ request }) => {
    await delay();
    const moi = autoriser(request, "referentiels.gerer");
    if (moi instanceof Response) return moi;
    const s = saisieTiers(await corpsJson<FournisseurSaisie>(request));
    const erreurs = validerFournisseur(s);
    if (Object.keys(erreurs).length > 0) return erreursChamps(erreurs);
    const { fournisseurs } = base.donnees();
    const fournisseur: Fournisseur = {
      id: crypto.randomUUID(),
      code: prochainCode("FOU-", fournisseurs.map((f) => f.code), 3),
      ...s,
      actif: true,
    };
    fournisseurs.push(fournisseur);
    base.sauver();
    return HttpResponse.json(fournisseur, { status: 201 });
  }),

  http.patch("*/api/fournisseurs/:id", async ({ request, params: p }) => {
    await delay();
    const moi = autoriser(request, "referentiels.gerer");
    if (moi instanceof Response) return moi;
    const cible = base.donnees().fournisseurs.find((x) => x.id === String(p.id));
    if (!cible) return erreur(404, "Fournisseur introuvable.");
    const corps = await corpsJson<FournisseurSaisie & { actif: boolean }>(request);
    const s = saisieTiers(corps, cible);
    const erreurs = validerFournisseur(s);
    if (Object.keys(erreurs).length > 0) return erreursChamps(erreurs);
    Object.assign(cible, s, { actif: typeof corps.actif === "boolean" ? corps.actif : cible.actif });
    base.sauver();
    return HttpResponse.json(cible);
  }),
];

/* ---------- Clients ---------- */

function saisieClient(corps: Partial<ClientSaisie>, actuel?: Client) {
  return { ...saisieTiers(corps, actuel), type: texte(corps.type ?? actuel?.type) };
}

const handlersClients = [
  http.get("*/api/clients", async ({ request }) => {
    await delay();
    const moi = authentifierPersonnel(request);
    if (moi instanceof Response) return moi;
    const q = params(request);
    const actif = booleen(q.get("actif"));
    const results = base
      .donnees()
      .clients.filter((c) => actif === undefined || c.actif === actif)
      .filter((c) => !q.get("type") || c.type === q.get("type"))
      .filter((c) => correspond(q.get("search") ?? "", c.code, c.nom, c.contact, c.adresse))
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    return HttpResponse.json(page(results));
  }),

  http.post("*/api/clients", async ({ request }) => {
    await delay();
    const moi = autoriser(request, "clients.gerer");
    if (moi instanceof Response) return moi;
    const s = saisieClient(await corpsJson<ClientSaisie>(request));
    const erreurs = validerClient(s);
    if (Object.keys(erreurs).length > 0) return erreursChamps(erreurs);
    const { clients } = base.donnees();
    const client: Client = {
      id: crypto.randomUUID(),
      code: prochainCode("CLI-", clients.map((c) => c.code), 4),
      ...s,
      type: s.type as Client["type"],
      actif: true,
    };
    clients.push(client);
    base.sauver();
    return HttpResponse.json(client, { status: 201 });
  }),

  http.patch("*/api/clients/:id", async ({ request, params: p }) => {
    await delay();
    const moi = autoriser(request, "clients.gerer");
    if (moi instanceof Response) return moi;
    const cible = base.donnees().clients.find((x) => x.id === String(p.id));
    if (!cible) return erreur(404, "Client introuvable.");
    const corps = await corpsJson<ClientSaisie & { actif: boolean }>(request);
    const s = saisieClient(corps, cible);
    const erreurs = validerClient(s);
    if (Object.keys(erreurs).length > 0) return erreursChamps(erreurs);
    Object.assign(cible, s, { actif: typeof corps.actif === "boolean" ? corps.actif : cible.actif });
    base.sauver();
    return HttpResponse.json(cible);
  }),
];

/* ---------- Lots et réception ---------- */

const handlersLots = [
  http.get("*/api/lots", async ({ request }) => {
    await delay();
    const moi = authentifierPersonnel(request);
    if (moi instanceof Response) return moi;
    const q = params(request);
    const aujourdHui = horloge.maintenant();
    const tri = q.get("ordering") ?? "date_peremption";
    const taille = Number(q.get("page_size")) || undefined;

    const results = base
      .donnees()
      .lots.filter((l) => !q.get("produit") || l.produit === q.get("produit"))
      .map(publierLot)
      .filter((l) => !q.get("statut") || l.statut === q.get("statut"))
      .filter((l) => !q.get("peremption") || codePeremption(l.date_peremption, undefined, aujourdHui) === q.get("peremption"))
      .filter((l) => correspond(q.get("search") ?? "", l.numero_lot, l.produit_code, l.produit_designation, l.fournisseur_nom))
      .sort((a, b) =>
        tri === "-date_reception"
          ? b.date_reception.localeCompare(a.date_reception)
          : a.date_peremption.localeCompare(b.date_peremption),
      );
    return HttpResponse.json(page(taille ? results.slice(0, taille) : results));
  }),

  http.get("*/api/lots/:id/mouvements", async ({ request, params: p }) => {
    await delay();
    const moi = authentifierPersonnel(request);
    if (moi instanceof Response) return moi;
    const lot = base.donnees().lots.find((l) => l.id === String(p.id));
    if (!lot) return erreur(404, "Lot introuvable.");
    const mouvements: MouvementStock[] = base
      .donnees()
      .mouvements.filter((m) => m.lot === lot.id)
      .sort((a, b) => b.date_mouvement.localeCompare(a.date_mouvement))
      .map((m) => ({ ...m, utilisateur_nom: base.parId(m.utilisateur)?.nom ?? "—" }));
    return HttpResponse.json(mouvements);
  }),

  http.post("*/api/receptions", async ({ request }) => {
    await delay();
    const moi = autoriser(request, "stock.receptionner");
    if (moi instanceof Response) return moi;
    const corps = await corpsJson<ReceptionSaisie>(request);
    const s = {
      produit: texte(corps.produit),
      fournisseur: texte(corps.fournisseur),
      numero_lot: texte(corps.numero_lot).trim().toUpperCase(),
      date_fabrication: texte(corps.date_fabrication),
      date_peremption: texte(corps.date_peremption),
      quantite_recue: texte(corps.quantite_recue),
      emplacement: texte(corps.emplacement).trim().toUpperCase(),
    };
    const aujourdHui = horloge.maintenant();
    const erreurs: Record<string, string> = { ...validerReception(s, aujourdHui) };
    const { produits, fournisseurs, lots, mouvements } = base.donnees();
    const produit = produits.find((p) => p.id === s.produit);
    const fournisseur = fournisseurs.find((f) => f.id === s.fournisseur);
    if (!erreurs.produit && !produit?.actif) erreurs.produit = "Produit inconnu ou désactivé.";
    if (!erreurs.fournisseur && !fournisseur?.actif) erreurs.fournisseur = "Fournisseur inconnu ou désactivé.";
    if (!erreurs.numero_lot && lots.some((l) => l.produit === s.produit && l.numero_lot === s.numero_lot)) {
      erreurs.numero_lot = "Ce lot a déjà été reçu pour ce produit.";
    }
    if (Object.keys(erreurs).length > 0) return erreursChamps(erreurs);

    const maintenant = aujourdHui.toISOString();
    const lot: LotStocke = {
      id: crypto.randomUUID(),
      numero_lot: s.numero_lot,
      produit: s.produit,
      fournisseur: s.fournisseur,
      date_fabrication: s.date_fabrication || null,
      date_peremption: s.date_peremption,
      quantite_recue: Number(s.quantite_recue),
      statut: corps.quarantaine === true ? "QUARANTAINE" : "DISPONIBLE",
      emplacement: s.emplacement,
      date_reception: maintenant,
    };
    lots.push(lot);
    // RG-06 : toute variation de stock passe par un mouvement tracé.
    mouvements.push({
      id: crypto.randomUUID(),
      lot: lot.id,
      date_mouvement: maintenant,
      type: "ENTREE",
      quantite: lot.quantite_recue,
      motif: `Réception ${fournisseur?.nom ?? ""}`,
      reference: lot.numero_lot,
      utilisateur: moi.id,
    });
    base.sauver();
    return HttpResponse.json(publierLot(lot), { status: 201 });
  }),

  /* F-22, RG-06 : un inventaire ne corrige jamais un mouvement, il ajoute un AJUSTEMENT par écart. */
  http.post("*/api/inventaires", async ({ request }) => {
    await delay();
    const moi = autoriser(request, "stock.ajuster");
    if (moi instanceof Response) return moi;
    const corps = await corpsJson<InventaireSaisie>(request);
    const lignes = Array.isArray(corps.lignes) ? corps.lignes : [];
    if (lignes.length === 0) return erreur(400, "Saisissez au moins une quantité comptée.");
    const { lots, mouvements } = base.donnees();
    const maintenant = horloge.maintenant();
    const reference = `INV-${maintenant.toISOString().slice(0, 10)}-${String(maintenant.getHours()).padStart(2, "0")}${String(maintenant.getMinutes()).padStart(2, "0")}`;
    const ecarts: { lot: LotStocke; ecart: number; motif: string }[] = [];
    for (const ligne of lignes) {
      const lot = lots.find((l) => l.id === ligne.lot);
      if (!lot) return erreur(404, "Lot introuvable.");
      if (lot.statut === "RETIRE") return erreur(409, `Le lot ${lot.numero_lot} est retiré du stock : il ne se compte plus.`);
      const compte = Number(ligne.quantite_comptee);
      if (!Number.isInteger(compte) || compte < 0) return erreur(400, `Quantité comptée invalide pour le lot ${lot.numero_lot}.`);
      const ecart = compte - quantiteLot(lot.id);
      const motif = String(ligne.motif ?? "").trim();
      if (ecart !== 0 && motif.length < 3) return erreur(400, `Indiquez la raison de l’écart pour le lot ${lot.numero_lot}.`);
      if (ecart !== 0) ecarts.push({ lot, ecart, motif });
    }
    for (const { lot, ecart, motif } of ecarts) {
      mouvements.push({
        id: crypto.randomUUID(),
        lot: lot.id,
        date_mouvement: maintenant.toISOString(),
        type: "AJUSTEMENT",
        quantite: ecart,
        motif: `Inventaire : ${motif}`,
        reference,
        utilisateur: moi.id,
      });
    }
    base.sauver();
    return HttpResponse.json({ reference, lots_comptes: lignes.length, ajustements: ecarts.length }, { status: 201 });
  }),

  /* F-21 : quarantaine, remise en vente ou retrait d'un lot, toujours avec un motif. */
  http.post("*/api/lots/:id/statut", async ({ request, params: p }) => {
    await delay();
    const moi = autoriser(request, "stock.ajuster");
    if (moi instanceof Response) return moi;
    const corps = await corpsJson<ChangementStatutLot>(request);
    const motif = String(corps.motif ?? "").trim();
    if (motif.length < 3) return HttpResponse.json({ motif: ["Indiquez le motif."] }, { status: 400 });
    const lot = base.donnees().lots.find((l) => l.id === String(p.id));
    if (!lot) return erreur(404, "Lot introuvable.");
    if (lot.statut === "RETIRE") return erreur(409, "Ce lot est déjà retiré du stock.");
    const maintenant = horloge.maintenant();
    if (corps.statut === "DISPONIBLE" && codePeremption(lot.date_peremption, undefined, maintenant) === "PERIME") {
      return erreur(409, "Un lot périmé ne peut pas être remis en vente.");
    }
    if (corps.statut === "RETIRE") {
      const restant = quantiteLot(lot.id);
      // RG-06 : le stock sort par un mouvement RETRAIT, jamais par suppression.
      if (restant > 0) {
        base.donnees().mouvements.push({
          id: crypto.randomUUID(),
          lot: lot.id,
          date_mouvement: maintenant.toISOString(),
          type: "RETRAIT",
          quantite: restant,
          motif: `Retrait : ${motif}`,
          reference: lot.numero_lot,
          utilisateur: moi.id,
        });
      }
      lot.statut = "RETIRE";
    } else if (corps.statut === "QUARANTAINE" || corps.statut === "DISPONIBLE") {
      lot.statut = corps.statut;
    } else {
      return erreur(400, "Statut inconnu.");
    }
    base.sauver();
    return HttpResponse.json(publierLot(lot));
  }),
];

export const handlersStock = [...handlersProduits, ...handlersFournisseurs, ...handlersClients, ...handlersLots];

