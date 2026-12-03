import { delay, http, HttpResponse } from "msw";
import type { BonPreparation, Commande, CommandeSaisie, Disponibilite, Livraison, Prelevement } from "@/api/types";
import { aDesErreurs, peutPasser, prelever, validerCommande } from "@/domain/commandes";
import type { StatutCommande } from "@/domain/statuts";
import { base } from "./base";
import type { CommandeStockee, LigneStockee, LivraisonStockee } from "./donneesCommandes";
import { lotsVendables, stockDisponible } from "./handlersStock";
import { authentifierPersonnel, autoriser, corpsJson, correspond, erreur, horloge, page } from "./outils";

/**
 * Commandes (F-09 à F-13), préparation FEFO (F-28) et livraisons (F-29 à F-31).
 * Chaque action contrôle le droit (RG-10) puis le passage de statut (RG-07).
 */

const nomCompte = (id: string | null) => (id ? (base.parId(id)?.nom ?? "—") : null);
const params = (request: Request) => new URL(request.url).searchParams;

export function publier(c: CommandeStockee): Commande {
  const { produits, clients } = base.donnees();
  const { preparateur, ...reste } = c;
  return {
    ...reste,
    client_nom: clients.find((x) => x.id === c.client)?.nom ?? "",
    cree_par_nom: nomCompte(c.cree_par) ?? "—",
    preparateur_nom: nomCompte(preparateur),
    lignes: c.lignes.map((l) => {
      const p = produits.find((x) => x.id === l.produit);
      return { ...l, produit_code: p?.code ?? "", produit_designation: p?.designation ?? "" };
    }),
  };
}

function trouver(id: unknown) {
  return base.donnees().commandes.find((c) => c.id === String(id));
}

/** Refus métier quand le statut ne permet pas l'action (RG-07). */
function refusStatut(c: CommandeStockee, vers: StatutCommande) {
  return peutPasser(c.statut, vers) ? null : erreur(409, `Action impossible : la commande ${c.numero} est au statut ${c.statut}.`);
}

export function prochainNumero(): string {
  const annee = horloge.maintenant().getFullYear();
  const prefixe = `CMD-${annee}-`;
  const max = base
    .donnees()
    .commandes.filter((c) => c.numero.startsWith(prefixe))
    .reduce((m, c) => Math.max(m, Number(c.numero.slice(prefixe.length)) || 0), 0);
  return `${prefixe}${String(max + 1).padStart(4, "0")}`;
}

/** Contrôle la saisie (mêmes règles que le formulaire) et construit les lignes. */
export function lignesDepuis(corps: Partial<CommandeSaisie>): { lignes: LigneStockee[] } | { refus: Response } {
  const saisies = Array.isArray(corps.lignes) ? corps.lignes : [];
  const erreurs = validerCommande(
    String(corps.client ?? ""),
    saisies.map((l) => ({ produit: String(l.produit ?? ""), quantite: String(l.quantite_demandee ?? "") })),
  );
  const { produits, clients } = base.donnees();
  if (!erreurs.client && !clients.find((c) => c.id === corps.client)?.actif) erreurs.client = "Client inconnu ou désactivé.";
  const introuvable = saisies.findIndex((l) => !produits.find((p) => p.id === l.produit)?.actif);
  if (!erreurs.parLigne && introuvable >= 0) erreurs.parLigne = { [introuvable]: "Produit inconnu ou retiré du catalogue." };
  if (aDesErreurs(erreurs)) {
    const champs: Record<string, string[]> = {};
    if (erreurs.client) champs.client = [erreurs.client];
    const premiere = erreurs.lignes ?? Object.values(erreurs.parLigne ?? {})[0];
    if (premiere) champs.lignes = [premiere];
    return { refus: HttpResponse.json(champs, { status: 400 }) };
  }
  return {
    lignes: saisies.map((l) => ({
      id: crypto.randomUUID(),
      produit: String(l.produit),
      quantite_demandee: Number(l.quantite_demandee),
      quantite_reservee: 0,
      quantite_servie: 0,
      prix_unitaire: produits.find((p) => p.id === l.produit)?.prix_unitaire ?? 0,
    })),
  };
}

export const total = (lignes: LigneStockee[]) => lignes.reduce((t, l) => t + l.quantite_demandee * l.prix_unitaire, 0);

/** Bon de préparation : proposition FEFO tant que la préparation n'est pas confirmée. */
function bonPreparation(c: CommandeStockee): BonPreparation {
  const { produits, lots, prelevements } = base.donnees();
  const designation = (id: string) => produits.find((p) => p.id === id)?.designation ?? "";
  const ligneDe = (id: string) => c.lignes.find((l) => l.id === id);
  const detail = (ligne: string, lot: string, quantite: number): Prelevement => {
    const l = lots.find((x) => x.id === lot);
    return {
      ligne,
      produit_designation: designation(ligneDe(ligne)?.produit ?? ""),
      lot,
      numero_lot: l?.numero_lot ?? "",
      date_peremption: l?.date_peremption ?? "",
      emplacement: l?.emplacement ?? "",
      quantite,
    };
  };
  const reliquatsDe = (servies: (l: LigneStockee) => number) =>
    c.lignes
      .map((l) => ({ ligne: l.id, produit_designation: designation(l.produit), quantite: l.quantite_demandee - servies(l) }))
      .filter((r) => r.quantite > 0);

  if (c.statut === "PRETE" || c.statut === "EXPEDIEE" || c.statut === "LIVREE") {
    return {
      commande: c.id,
      confirme: true,
      prelevements: prelevements.filter((p) => p.commande === c.id).map((p) => detail(p.ligne, p.lot, p.quantite)),
      reliquats: reliquatsDe((l) => l.quantite_servie),
    };
  }

  const servies = new Map<string, number>();
  const proposes = c.lignes.flatMap((l) => {
    // Le stock réservé par les autres commandes n'est pas prélevable (RG-05).
    const plafond = Math.min(l.quantite_demandee, stockDisponible(l.produit, c.id));
    const { prelevements: choix } = prelever(lotsVendables(l.produit), plafond);
    servies.set(l.id, choix.reduce((t, p) => t + p.quantite, 0));
    return choix.map((p) => detail(l.id, p.lot, p.quantite));
  });
  return { commande: c.id, confirme: false, prelevements: proposes, reliquats: reliquatsDe((l) => servies.get(l.id) ?? 0) };
}

export function publierLivraison(l: LivraisonStockee): Livraison {
  const { commandes, clients } = base.donnees();
  const commande = commandes.find((c) => c.id === l.commande);
  const client = clients.find((c) => c.id === commande?.client);
  return {
    ...l,
    commande_numero: commande?.numero ?? "",
    client_nom: client?.nom ?? "",
    adresse: client?.adresse ?? "",
    livreur_nom: nomCompte(l.livreur) ?? "—",
  };
}

export const handlersCommandes = [
  /* ---------- Lecture ---------- */

  http.get("*/api/commandes", async ({ request }) => {
    await delay();
    const moi = authentifierPersonnel(request);
    if (moi instanceof Response) return moi;
    const q = params(request);
    const statuts = q.get("statut")?.split(",").filter(Boolean) ?? [];
    const results = base
      .donnees()
      .commandes.filter((c) => statuts.length === 0 || statuts.includes(c.statut))
      .filter((c) => !q.get("client") || c.client === q.get("client"))
      .map(publier)
      .filter((c) => correspond(q.get("search") ?? "", c.numero, c.client_nom))
      .sort((a, b) => b.date_commande.localeCompare(a.date_commande));
    return HttpResponse.json(page(results));
  }),

  http.get("*/api/commandes/:id", async ({ request, params: p }) => {
    await delay();
    const moi = authentifierPersonnel(request);
    if (moi instanceof Response) return moi;
    const c = trouver(p.id);
    return c ? HttpResponse.json(publier(c)) : erreur(404, "Commande introuvable.");
  }),

  /* ---------- Saisie (F-09, F-10) ---------- */

  http.post("*/api/commandes/disponibilite", async ({ request }) => {
    const moi = authentifierPersonnel(request);
    if (moi instanceof Response) return moi;
    const corps = await corpsJson<CommandeSaisie>(request);
    const lignes = Array.isArray(corps.lignes) ? corps.lignes : [];
    const rapport: Disponibilite[] = lignes
      .filter((l) => typeof l.produit === "string" && l.produit)
      .map((l) => ({ produit: l.produit, demande: Number(l.quantite_demandee) || 0, disponible: stockDisponible(l.produit) }));
    return HttpResponse.json(rapport);
  }),

  http.post("*/api/commandes", async ({ request }) => {
    await delay();
    const moi = autoriser(request, "commandes.creer");
    if (moi instanceof Response) return moi;
    const corps = await corpsJson<CommandeSaisie>(request);
    const resultat = lignesDepuis(corps);
    if ("refus" in resultat) return resultat.refus;
    // Le brouillon ne réserve rien : il peut être enregistré même si le stock manque (F-10).
    const commande: CommandeStockee = {
      id: crypto.randomUUID(),
      numero: prochainNumero(),
      client: String(corps.client),
      date_commande: horloge.maintenant().toISOString(),
      statut: "BROUILLON",
      montant_total: total(resultat.lignes),
      remarques: String(corps.remarques ?? "").trim(),
      lignes: resultat.lignes,
      cree_par: moi.id,
      date_validation: null,
      preparateur: null,
    };
    base.donnees().commandes.push(commande);
    base.sauver();
    return HttpResponse.json(publier(commande), { status: 201 });
  }),

  http.patch("*/api/commandes/:id", async ({ request, params: p }) => {
    await delay();
    const moi = autoriser(request, "commandes.creer");
    if (moi instanceof Response) return moi;
    const c = trouver(p.id);
    if (!c) return erreur(404, "Commande introuvable.");
    if (c.statut !== "BROUILLON") return erreur(409, "Seul un brouillon peut être modifié.");
    const corps = await corpsJson<CommandeSaisie>(request);
    const resultat = lignesDepuis(corps);
    if ("refus" in resultat) return resultat.refus;
    Object.assign(c, {
      client: String(corps.client),
      remarques: String(corps.remarques ?? "").trim(),
      lignes: resultat.lignes,
      montant_total: total(resultat.lignes),
    });
    base.sauver();
    return HttpResponse.json(publier(c));
  }),

  /* ---------- Validation et annulation (F-11, F-12) ---------- */

  http.post("*/api/commandes/:id/valider", async ({ request, params: p }) => {
    await delay();
    const moi = autoriser(request, "commandes.valider");
    if (moi instanceof Response) return moi;
    const c = trouver(p.id);
    if (!c) return erreur(404, "Commande introuvable.");
    const refus = refusStatut(c, "VALIDEE");
    if (refus) return refus;
    // Réserve ce que le stock peut couvrir ; le reste sera un reliquat (RG-05, F-13).
    for (const l of c.lignes) l.quantite_reservee = Math.min(l.quantite_demandee, stockDisponible(l.produit, c.id));
    c.statut = "VALIDEE";
    c.date_validation = horloge.maintenant().toISOString();
    base.sauver();
    return HttpResponse.json(publier(c));
  }),

  http.post("*/api/commandes/:id/annuler", async ({ request, params: p }) => {
    await delay();
    const moi = autoriser(request, "commandes.annuler");
    if (moi instanceof Response) return moi;
    const c = trouver(p.id);
    if (!c) return erreur(404, "Commande introuvable.");
    const refus = refusStatut(c, "ANNULEE");
    if (refus) return refus;
    c.statut = "ANNULEE";
    for (const l of c.lignes) l.quantite_reservee = 0;
    base.sauver();
    return HttpResponse.json(publier(c));
  }),

  /* ---------- Préparation FEFO (F-28, diagramme 10) ---------- */

  http.post("*/api/commandes/:id/preparer", async ({ request, params: p }) => {
    await delay();
    const moi = autoriser(request, "preparation.realiser");
    if (moi instanceof Response) return moi;
    const c = trouver(p.id);
    if (!c) return erreur(404, "Commande introuvable.");
    const refus = refusStatut(c, "EN_PREPARATION");
    if (refus) return refus;
    c.statut = "EN_PREPARATION";
    c.preparateur = moi.id;
    base.sauver();
    return HttpResponse.json(publier(c));
  }),

  http.get("*/api/commandes/:id/preparation", async ({ request, params: p }) => {
    await delay();
    const moi = authentifierPersonnel(request);
    if (moi instanceof Response) return moi;
    const c = trouver(p.id);
    if (!c) return erreur(404, "Commande introuvable.");
    if (c.statut === "BROUILLON" || c.statut === "ANNULEE") return erreur(409, "Cette commande n’a pas de bon de préparation.");
    return HttpResponse.json(bonPreparation(c));
  }),

  http.post("*/api/commandes/:id/confirmer-preparation", async ({ request, params: p }) => {
    await delay();
    const moi = autoriser(request, "preparation.realiser");
    if (moi instanceof Response) return moi;
    const c = trouver(p.id);
    if (!c) return erreur(404, "Commande introuvable.");
    const refus = refusStatut(c, "PRETE");
    if (refus) return refus;

    // Recalculé au moment de confirmer : le stock a pu bouger depuis l'ouverture du bon.
    const bon = bonPreparation(c);
    const { prelevements, mouvements } = base.donnees();
    const maintenant = horloge.maintenant().toISOString();
    for (const pr of bon.prelevements) {
      prelevements.push({ id: crypto.randomUUID(), commande: c.id, ligne: pr.ligne, lot: pr.lot, quantite: pr.quantite });
      // RG-06 : chaque prélèvement crée un mouvement SORTIE traçable.
      mouvements.push({
        id: crypto.randomUUID(),
        lot: pr.lot,
        date_mouvement: maintenant,
        type: "SORTIE",
        quantite: pr.quantite,
        motif: "Préparation de commande",
        reference: c.numero,
        utilisateur: moi.id,
      });
    }
    for (const l of c.lignes) {
      l.quantite_servie = bon.prelevements.filter((x) => x.ligne === l.id).reduce((t, x) => t + x.quantite, 0);
    }
    c.statut = "PRETE";
    c.preparateur = moi.id;
    base.sauver();
    return HttpResponse.json(publier(c));
  }),

  /* ---------- Livraison (F-29 à F-31) ---------- */

  http.get("*/api/livreurs", ({ request }) => {
    const moi = authentifierPersonnel(request);
    if (moi instanceof Response) return moi;
    const livreurs = base
      .comptes()
      .filter((c) => c.role === "LIVREUR" && c.statut === "ACTIF")
      .map((c) => ({ id: c.id, nom: c.nom }));
    return HttpResponse.json(livreurs);
  }),

  http.post("*/api/commandes/:id/expedier", async ({ request, params: p }) => {
    await delay();
    const moi = autoriser(request, "livraisons.expedier");
    if (moi instanceof Response) return moi;
    const c = trouver(p.id);
    if (!c) return erreur(404, "Commande introuvable.");
    const refus = refusStatut(c, "EXPEDIEE");
    if (refus) return refus;
    const corps = await corpsJson<{ livreur: string }>(request);
    const livreur = base.parId(String(corps.livreur ?? ""));
    if (!livreur || livreur.role !== "LIVREUR" || livreur.statut !== "ACTIF") {
      return HttpResponse.json({ livreur: ["Choisissez un livreur actif."] }, { status: 400 });
    }
    const livraison: LivraisonStockee = {
      id: crypto.randomUUID(),
      commande: c.id,
      statut: "EN_COURS",
      livreur: livreur.id,
      date_depart: horloge.maintenant().toISOString(),
      date_livraison: null,
      remarques: "",
    };
    base.donnees().livraisons.push(livraison);
    c.statut = "EXPEDIEE";
    base.sauver();
    return HttpResponse.json(publierLivraison(livraison), { status: 201 });
  }),

  http.get("*/api/livraisons", async ({ request }) => {
    await delay();
    const moi = authentifierPersonnel(request);
    if (moi instanceof Response) return moi;
    const statut = params(request).get("statut");
    const results = base
      .donnees()
      // Un livreur ne voit que ses propres tournées.
      .livraisons.filter((l) => moi.role !== "LIVREUR" || l.livreur === moi.id)
      .filter((l) => !statut || l.statut === statut)
      .sort((a, b) => b.date_depart.localeCompare(a.date_depart))
      .map(publierLivraison);
    return HttpResponse.json(page(results));
  }),

  http.post("*/api/livraisons/:id/:issue", async ({ request, params: p }) => {
    await delay();
    const issue = String(p.issue);
    if (issue !== "livrer" && issue !== "retourner") return erreur(404, "Action inconnue.");
    const moi = autoriser(request, "livraisons.confirmer");
    if (moi instanceof Response) return moi;
    const livraison = base.donnees().livraisons.find((l) => l.id === String(p.id));
    if (!livraison) return erreur(404, "Livraison introuvable.");
    if (moi.role === "LIVREUR" && livraison.livreur !== moi.id) return erreur(403, "Cette livraison est confiée à un autre livreur.");
    if (livraison.statut !== "EN_COURS") return erreur(409, "Cette livraison est déjà clôturée.");
    const corps = await corpsJson<{ remarques: string }>(request);
    const remarques = String(corps.remarques ?? "").trim();
    if (issue === "retourner" && !remarques) {
      return HttpResponse.json({ remarques: ["Indiquez le motif du retour."] }, { status: 400 });
    }
    livraison.remarques = remarques;
    livraison.date_livraison = horloge.maintenant().toISOString();
    livraison.statut = issue === "livrer" ? "LIVREE" : "RETOURNEE";
    // RG-07 : un retour se gère au niveau de la livraison, la commande reste expédiée.
    const commande = base.donnees().commandes.find((c) => c.id === livraison.commande);
    if (commande && issue === "livrer" && peutPasser(commande.statut, "LIVREE")) commande.statut = "LIVREE";
    base.sauver();
    return HttpResponse.json(publierLivraison(livraison));
  }),
];
