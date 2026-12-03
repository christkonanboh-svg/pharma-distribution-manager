import { delay, http, HttpResponse } from "msw";
import type { CommandeClientSaisie, EspaceClient, ProduitCatalogue, SuiviCommandeClient } from "@/api/types";
import { etatStock } from "@/domain/stock";
import { base } from "./base";
import type { CompteStocke } from "./donnees";
import type { ClientStocke } from "./donneesStock";
import type { CommandeStockee } from "./donneesCommandes";
import { lignesDepuis, prochainNumero, publier, publierLivraison, total } from "./handlersCommandes";
import { stockDisponible } from "./handlersStock";
import { authentifier, corpsJson, correspond, erreur, horloge, page } from "./outils";

/**
 * Espace client (pharmacies, structures de santé). Le client est toujours
 * déduit du jeton : une page ne peut jamais demander les données d'un autre.
 */

type Session = { moi: CompteStocke; client: ClientStocke };

function authentifierClient(request: Request): Session | Response {
  const moi = authentifier(request);
  if (moi instanceof Response) return moi;
  if (moi.role !== "CLIENT") return erreur(403, "Réservé aux clients de la DPCI.");
  const client = base.donnees().clients.find((c) => c.id === moi.client);
  if (!client) return erreur(403, "Ce compte n’est relié à aucune fiche client. Contactez la DPCI.");
  if (!client.actif) return erreur(403, "Votre fiche client est désactivée. Contactez la DPCI.");
  return { moi, client };
}

/** Commande du client connecté ; 404 aussi pour celle d'un autre, pour ne rien révéler. */
function sienne(session: Session, id: unknown): CommandeStockee | undefined {
  return base.donnees().commandes.find((c) => c.id === String(id) && c.client === session.client.id);
}

export const handlersClient = [
  http.get("*/api/client/moi", async ({ request }) => {
    await delay();
    const session = authentifierClient(request);
    if (session instanceof Response) return session;
    const commercial = base.comptes().find((c) => c.role === "RESPONSABLE_COMMERCIAL" && c.statut === "ACTIF");
    const reponse: EspaceClient = {
      client: session.client,
      interlocuteur: commercial ? { nom: commercial.nom, email: commercial.email } : null,
    };
    return HttpResponse.json(reponse);
  }),

  http.get("*/api/client/catalogue", async ({ request }) => {
    await delay();
    const session = authentifierClient(request);
    if (session instanceof Response) return session;
    const q = new URL(request.url).searchParams;
    const results: ProduitCatalogue[] = base
      .donnees()
      .produits.filter((p) => p.actif)
      .filter((p) => !q.get("categorie") || p.categorie === q.get("categorie"))
      .filter((p) => correspond(q.get("search") ?? "", p.designation, p.code, p.categorie))
      .sort((a, b) => a.designation.localeCompare(b.designation))
      .map((p) => ({
        id: p.id,
        code: p.code,
        designation: p.designation,
        forme: p.forme,
        dosage: p.dosage,
        categorie: p.categorie,
        prix_unitaire: p.prix_unitaire,
        disponibilite: etatStock(stockDisponible(p.id), p.seuil_stock_minimal),
      }));
    return HttpResponse.json(page(results));
  }),

  http.get("*/api/client/commandes", async ({ request }) => {
    await delay();
    const session = authentifierClient(request);
    if (session instanceof Response) return session;
    const results = base
      .donnees()
      .commandes.filter((c) => c.client === session.client.id)
      .sort((a, b) => b.date_commande.localeCompare(a.date_commande))
      .map(publier);
    return HttpResponse.json(page(results));
  }),

  http.get("*/api/client/commandes/:id", async ({ request, params }) => {
    await delay();
    const session = authentifierClient(request);
    if (session instanceof Response) return session;
    const c = sienne(session, params.id);
    if (!c) return erreur(404, "Commande introuvable.");
    const livraison = base.donnees().livraisons.find((l) => l.commande === c.id);
    const suivi: SuiviCommandeClient = { commande: publier(c), livraison: livraison ? publierLivraison(livraison) : null };
    return HttpResponse.json(suivi);
  }),

  // La commande arrive en brouillon : le responsable commercial la valide (RG-07).
  http.post("*/api/client/commandes", async ({ request }) => {
    await delay();
    const session = authentifierClient(request);
    if (session instanceof Response) return session;
    const corps = await corpsJson<CommandeClientSaisie>(request);
    const resultat = lignesDepuis({ ...corps, client: session.client.id });
    if ("refus" in resultat) return resultat.refus;
    const commande: CommandeStockee = {
      id: crypto.randomUUID(),
      numero: prochainNumero(),
      client: session.client.id,
      date_commande: horloge.maintenant().toISOString(),
      statut: "BROUILLON",
      montant_total: total(resultat.lignes),
      remarques: String(corps.remarques ?? "").trim(),
      lignes: resultat.lignes,
      cree_par: session.moi.id,
      date_validation: null,
      preparateur: null,
    };
    base.donnees().commandes.push(commande);
    base.sauver();
    return HttpResponse.json(publier(commande), { status: 201 });
  }),

  // Le client ne peut annuler qu'avant la validation ; ensuite, il passe par son interlocuteur.
  http.post("*/api/client/commandes/:id/annuler", async ({ request, params }) => {
    await delay();
    const session = authentifierClient(request);
    if (session instanceof Response) return session;
    const c = sienne(session, params.id);
    if (!c) return erreur(404, "Commande introuvable.");
    if (c.statut !== "BROUILLON") return erreur(409, "Cette commande est déjà validée : contactez votre interlocuteur DPCI.");
    c.statut = "ANNULEE";
    base.sauver();
    return HttpResponse.json(publier(c));
  }),
];
