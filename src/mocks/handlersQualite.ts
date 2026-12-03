import { delay, http, HttpResponse } from "msw";
import type { Alerte, ClientLivre, FicheTracabilite, MouvementStock, RappelLot, TableauDeBord } from "@/api/types";
import { calculerAlertes } from "@/domain/alertes";
import { codePeremption } from "@/domain/stock";
import { base, type RappelStocke } from "./base";
import { publier as publierCommande, publierLivraison } from "./handlersCommandes";
import { publierLot, publierProduit, quantiteLot, stockDisponible } from "./handlersStock";
import { authentifierPersonnel, autoriser, corpsJson, erreur, horloge, page } from "./outils";

/**
 * Alertes (F-19, F-20), traçabilité (F-23 à F-25), rappels de lots (F-26, F-27,
 * RG-08) et tableau de bord. Les alertes sont recalculées à chaque lecture :
 * seule la décision « traitée » est enregistrée.
 */

const nom = (id: string) => base.parId(id)?.nom ?? "—";

/* ---------- Alertes ---------- */

export function alertes(): Alerte[] {
  const { lots, produits, alertesTraitees } = base.donnees();
  const designation = (id: string) => produits.find((p) => p.id === id)?.designation ?? "";
  const calculees = calculerAlertes(
    lots.map((l) => ({
      id: l.id,
      numero_lot: l.numero_lot,
      produit: l.produit,
      produit_designation: designation(l.produit),
      date_peremption: l.date_peremption,
      statut: l.statut,
      quantite: quantiteLot(l.id),
    })),
    produits.map((p) => ({
      id: p.id,
      code: p.code,
      designation: p.designation,
      disponible: stockDisponible(p.id),
      seuil: p.seuil_stock_minimal,
      actif: p.actif,
    })),
    horloge.maintenant(),
  );
  return calculees.map((a) => {
    // Une alerte traitée redevient active si sa gravité change.
    const t = alertesTraitees.find((x) => x.cle === a.cle && x.niveau === a.niveau);
    return {
      ...a,
      statut: t ? "TRAITEE" : "ACTIVE",
      traitee_par_nom: t ? nom(t.par) : null,
      date_traitement: t?.date ?? null,
    };
  });
}

/* ---------- Traçabilité ---------- */

function mouvementsDuLot(lotId: string): MouvementStock[] {
  return base
    .donnees()
    .mouvements.filter((m) => m.lot === lotId)
    .sort((a, b) => b.date_mouvement.localeCompare(a.date_mouvement))
    .map((m) => ({ ...m, utilisateur_nom: nom(m.utilisateur) }));
}

/** Clients servis à partir d'un lot : prélèvement → commande → client (RG-08). */
function clientsDuLot(lotId: string): ClientLivre[] {
  const { prelevements, commandes, clients, mouvements } = base.donnees();
  const parCommande = new Map<string, number>();
  for (const p of prelevements.filter((x) => x.lot === lotId)) {
    parCommande.set(p.commande, (parCommande.get(p.commande) ?? 0) + p.quantite);
  }
  return [...parCommande.entries()]
    .flatMap(([commandeId, quantite]) => {
      const c = commandes.find((x) => x.id === commandeId);
      if (!c) return [];
      const client = clients.find((x) => x.id === c.client);
      const sortie = mouvements.find((m) => m.lot === lotId && m.type === "SORTIE" && m.reference === c.numero);
      return [
        {
          client: c.client,
          client_nom: client?.nom ?? "",
          telephone: client?.telephone ?? "",
          commande: c.id,
          commande_numero: c.numero,
          commande_statut: c.statut,
          quantite,
          date_sortie: sortie?.date_mouvement ?? c.date_commande,
        },
      ];
    })
    .sort((a, b) => b.date_sortie.localeCompare(a.date_sortie));
}

function publierRappel(r: RappelStocke): RappelLot {
  const { lots, produits, commandes, clients } = base.donnees();
  const lot = lots.find((l) => l.id === r.lot);
  return {
    id: r.id,
    lot: r.lot,
    numero_lot: lot?.numero_lot ?? "",
    produit_designation: produits.find((p) => p.id === lot?.produit)?.designation ?? "",
    motif: r.motif,
    date_rappel: r.date_rappel,
    declenche_par_nom: nom(r.declenche_par),
    // Clôturé quand tous les clients concernés ont été prévenus.
    statut: r.clients.every((c) => c.statut === "NOTIFIE") ? "CLOTURE" : "EN_COURS",
    quantite_retiree: r.quantite_retiree,
    clients: r.clients.map((rc) => {
      const commande = commandes.find((c) => c.id === rc.commande);
      const client = clients.find((c) => c.id === rc.client);
      return {
        ...rc,
        client_nom: client?.nom ?? "",
        telephone: client?.telephone ?? "",
        commande_numero: commande?.numero ?? "",
        commande_statut: commande?.statut ?? "LIVREE",
      };
    }),
  };
}

/** AAAA-MM-JJ en heure locale. */
function jourLocal(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const handlersQualite = [
  /* ---------- Alertes ---------- */

  http.get("*/api/alertes", async ({ request }) => {
    await delay();
    const moi = authentifierPersonnel(request);
    if (moi instanceof Response) return moi;
    const q = new URL(request.url).searchParams;
    const statut = q.get("statut") ?? "ACTIVE";
    const results = alertes()
      .filter((a) => !q.get("type") || a.type === q.get("type"))
      .filter((a) => statut === "TOUTES" || a.statut === statut);
    return HttpResponse.json(page(results));
  }),

  http.post("*/api/alertes/traiter", async ({ request }) => {
    await delay();
    const moi = autoriser(request, "alertes.traiter");
    if (moi instanceof Response) return moi;
    const { cle } = await corpsJson<{ cle: string }>(request);
    const alerte = alertes().find((a) => a.cle === cle);
    if (!alerte) return erreur(404, "Cette alerte n’est plus active.");
    const donnees = base.donnees();
    donnees.alertesTraitees = donnees.alertesTraitees.filter((t) => t.cle !== alerte.cle);
    donnees.alertesTraitees.push({
      cle: alerte.cle,
      niveau: alerte.niveau,
      par: moi.id,
      date: horloge.maintenant().toISOString(),
    });
    base.sauver();
    return HttpResponse.json(alertes().find((a) => a.cle === cle));
  }),

  /* ---------- Traçabilité ---------- */

  http.get("*/api/tracabilite/lots/:id", async ({ request, params }) => {
    await delay();
    const moi = authentifierPersonnel(request);
    if (moi instanceof Response) return moi;
    const lot = base.donnees().lots.find((l) => l.id === String(params.id));
    if (!lot) return erreur(404, "Lot introuvable.");
    const rappel = base.donnees().rappels.find((r) => r.lot === lot.id);
    const fiche: FicheTracabilite = {
      lot: publierLot(lot),
      mouvements: mouvementsDuLot(lot.id),
      clients: clientsDuLot(lot.id),
      rappel: rappel ? publierRappel(rappel) : null,
    };
    return HttpResponse.json(fiche);
  }),

  /* ---------- Rappels (RG-08) ---------- */

  http.get("*/api/rappels", async ({ request }) => {
    await delay();
    const moi = authentifierPersonnel(request);
    if (moi instanceof Response) return moi;
    const results = [...base.donnees().rappels]
      .sort((a, b) => b.date_rappel.localeCompare(a.date_rappel))
      .map(publierRappel);
    return HttpResponse.json(page(results));
  }),

  http.post("*/api/rappels", async ({ request }) => {
    await delay();
    const moi = autoriser(request, "rappels.declencher");
    if (moi instanceof Response) return moi;
    const corps = await corpsJson<{ lot: string; motif: string }>(request);
    const motif = String(corps.motif ?? "").trim();
    if (motif.length < 5) return HttpResponse.json({ motif: ["Décrivez le motif du rappel."] }, { status: 400 });
    const { lots, rappels, mouvements } = base.donnees();
    const lot = lots.find((l) => l.id === corps.lot);
    if (!lot) return erreur(404, "Lot introuvable.");
    if (rappels.some((r) => r.lot === lot.id)) return erreur(409, "Un rappel existe déjà pour ce lot.");
    if (lot.statut === "RETIRE") return erreur(409, "Ce lot est déjà retiré du stock.");

    const maintenant = horloge.maintenant().toISOString();
    const restant = quantiteLot(lot.id);
    // RG-08 : blocage immédiat. RG-06 : par un mouvement RETRAIT, jamais par suppression.
    if (restant > 0) {
      mouvements.push({
        id: crypto.randomUUID(),
        lot: lot.id,
        date_mouvement: maintenant,
        type: "RETRAIT",
        quantite: restant,
        motif: `Rappel : ${motif}`,
        reference: lot.numero_lot,
        utilisateur: moi.id,
      });
    }
    lot.statut = "RETIRE";
    const rappel: RappelStocke = {
      id: crypto.randomUUID(),
      lot: lot.id,
      motif,
      date_rappel: maintenant,
      declenche_par: moi.id,
      quantite_retiree: restant,
      clients: clientsDuLot(lot.id).map((c) => ({
        id: crypto.randomUUID(),
        client: c.client,
        commande: c.commande,
        quantite: c.quantite,
        date_sortie: c.date_sortie,
        statut: "A_CONTACTER",
        date_notification: null,
      })),
    };
    rappels.push(rappel);
    base.sauver();
    return HttpResponse.json(publierRappel(rappel), { status: 201 });
  }),

  http.post("*/api/rappels/:id/clients/:client/notifier", async ({ request, params }) => {
    await delay();
    const moi = autoriser(request, "rappels.notifier");
    if (moi instanceof Response) return moi;
    const rappel = base.donnees().rappels.find((r) => r.id === String(params.id));
    const ligne = rappel?.clients.find((c) => c.id === String(params.client));
    if (!rappel || !ligne) return erreur(404, "Client introuvable dans ce rappel.");
    ligne.statut = "NOTIFIE";
    ligne.date_notification = horloge.maintenant().toISOString();
    base.sauver();
    return HttpResponse.json(publierRappel(rappel));
  }),

  /* ---------- Tableau de bord ---------- */

  http.get("*/api/tableau-de-bord", async ({ request }) => {
    await delay();
    const moi = authentifierPersonnel(request);
    if (moi instanceof Response) return moi;
    const { commandes, lots, livraisons, rappels, produits } = base.donnees();
    const aujourdHui = horloge.maintenant();
    const compte = (statut: string) => commandes.filter((c) => c.statut === statut).length;

    const reponse: TableauDeBord = {
      indicateurs: {
        brouillons: compte("BROUILLON"),
        a_preparer: compte("VALIDEE") + compte("EN_PREPARATION"),
        pretes: compte("PRETE"),
        en_livraison: livraisons.filter((l) => l.statut === "EN_COURS").length,
        alertes_actives: alertes().filter((a) => a.statut === "ACTIVE").length,
        rappels_en_cours: rappels.map(publierRappel).filter((r) => r.statut === "EN_COURS").length,
      },
      dernieres_commandes: [...commandes]
        .sort((a, b) => b.date_commande.localeCompare(a.date_commande))
        .slice(0, 5)
        .map(publierCommande),
      lots_a_surveiller: lots
        .filter((l) => l.statut !== "RETIRE" && quantiteLot(l.id) > 0)
        .filter((l) => codePeremption(l.date_peremption, undefined, aujourdHui) !== "CONFORME")
        .sort((a, b) => a.date_peremption.localeCompare(b.date_peremption))
        .slice(0, 8)
        .map(publierLot),
      mes_livraisons: livraisons
        .filter((l) => l.statut === "EN_COURS" && (moi.role !== "LIVREUR" || l.livreur === moi.id))
        .map(publierLivraison),
      activite: Array.from({ length: 14 }, (_, i) => {
        const d = new Date(aujourdHui);
        d.setDate(d.getDate() - (13 - i));
        const jour = jourLocal(d);
        const du = commandes.filter((c) => c.statut !== "ANNULEE" && jourLocal(new Date(c.date_commande)) === jour);
        return { jour, commandes: du.length, montant: du.reduce((t, c) => t + c.montant_total, 0) };
      }),
      stock: (() => {
        const actifs = produits.filter((p) => p.actif).map(publierProduit);
        const n = (e: string) => actifs.filter((p) => p.etat_stock === e).length;
        return {
          en_stock: n("EN_STOCK"),
          sous_seuil: n("SOUS_SEUIL"),
          rupture: n("RUPTURE"),
          critiques: actifs
            .filter((p) => p.etat_stock !== "EN_STOCK")
            .sort((a, b) => a.stock_disponible / a.seuil_stock_minimal - b.stock_disponible / b.seuil_stock_minimal)
            .map(({ id, code, designation, dosage, stock_disponible, seuil_stock_minimal, etat_stock }) => ({
              id, code, designation, dosage, stock_disponible, seuil_stock_minimal, etat_stock,
            })),
        };
      })(),
      repartition: {
        commandes: (["BROUILLON", "VALIDEE", "EN_PREPARATION", "PRETE", "EXPEDIEE", "LIVREE"] as const).map((statut) => ({
          statut,
          n: compte(statut),
        })),
        peremption: (() => {
          const enStock = lots.filter((l) => l.statut !== "RETIRE" && quantiteLot(l.id) > 0);
          return (["CONFORME", "A_SURVEILLER", "PERIME"] as const).map((code) => ({
            code,
            n: enStock.filter((l) => codePeremption(l.date_peremption, undefined, aujourdHui) === code).length,
          }));
        })(),
      },
      livrees_7j: livraisons.filter(
        (l) => l.statut === "LIVREE" && l.date_livraison && aujourdHui.getTime() - Date.parse(l.date_livraison) < 7 * 86_400_000,
      ).length,
    };
    return HttpResponse.json(reponse);
  }),
];
