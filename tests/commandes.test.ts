import { setupServer } from "msw/node";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { BonPreparation, Commande, Livraison, Lot, Page, Produit, SessionOuverte } from "@/api/types";
import { peutPasser, prelever, validerCommande } from "@/domain/commandes";
import { base } from "@/mocks/base";
import { MOT_DE_PASSE_DEMO } from "@/mocks/donnees";
import { handlers } from "@/mocks/handlers";
import { horloge } from "@/mocks/outils";

describe("règles des commandes", () => {
  it("RG-07 : les statuts avancent, l'annulation n'est possible qu'avant la préparation", () => {
    expect(peutPasser("BROUILLON", "VALIDEE")).toBe(true);
    expect(peutPasser("VALIDEE", "ANNULEE")).toBe(true);
    expect(peutPasser("EN_PREPARATION", "ANNULEE")).toBe(false);
    expect(peutPasser("PRETE", "VALIDEE")).toBe(false);
    expect(peutPasser("LIVREE", "EXPEDIEE")).toBe(false);
  });

  it("RG-01 : prélève d'abord le lot qui périme le plus tôt, puis signale le reliquat", () => {
    const lots = [
      { id: "b", date_peremption: "2027-09-30", disponible: 198 },
      { id: "a", date_peremption: "2026-12-07", disponible: 42 },
      { id: "c", date_peremption: "2028-01-01", disponible: 0 },
    ];
    expect(prelever(lots, 100)).toEqual({
      prelevements: [
        { lot: "a", quantite: 42 },
        { lot: "b", quantite: 58 },
      ],
      reliquat: 0,
    });
    expect(prelever(lots, 300).reliquat).toBe(60);
  });

  it("valide la saisie : client, au moins une ligne, pas de doublon, quantité entière", () => {
    expect(validerCommande("", [])).toMatchObject({ client: expect.any(String), lignes: expect.any(String) });
    const e = validerCommande("c", [
      { produit: "p", quantite: "10" },
      { produit: "p", quantite: "5" },
      { produit: "q", quantite: "0" },
    ]);
    expect(e.parLigne).toEqual({ 1: expect.stringMatching(/déjà/), 2: expect.any(String) });
  });
});

const serveur = setupServer(...handlers);
const API = "http://dpci.test/api";
const LIVREUR = "00000000-0000-4000-8000-000000000006";

beforeAll(() => {
  serveur.listen({ onUnhandledFrame: "error" });
  horloge.maintenant = () => new Date("2026-11-25T10:00:00");
});
afterAll(() => serveur.close());
beforeEach(() => base.reinitialiser());

async function appel<T>(chemin: string, jeton: string, init: { method?: string; body?: unknown } = {}) {
  const reponse = await fetch(`${API}${chemin}`, {
    method: init.method ?? "GET",
    headers: { "Content-Type": "application/json", Authorization: `Token ${jeton}` },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  return { status: reponse.status, corps: (await reponse.json()) as T };
}

async function jeton(identifiant: string) {
  const reponse = await fetch(`${API}/auth/connexion`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifiant, mot_de_passe: MOT_DE_PASSE_DEMO }),
  });
  return ((await reponse.json()) as SessionOuverte).token;
}

async function produit(code: string, j: string) {
  const { corps } = await appel<Page<Produit>>(`/produits?search=${code}`, j);
  const p = corps.results.find((x) => x.code === code);
  if (!p) throw new Error(`Produit ${code} absent`);
  return p;
}

describe("faux serveur : de la commande à la livraison", () => {
  it("suit tout le cycle : brouillon, réservation, FEFO, sorties, livraison", async () => {
    const commercial = await jeton("a.konan");
    const magasin = await jeton("m.diabate");
    const livreur = await jeton("s.traore");
    const doliprane = await produit("PAR-1000", commercial);
    const client = base.donnees().clients[0]!.id;

    // Le brouillon ne réserve rien (F-09).
    const cree = await appel<Commande>("/commandes", commercial, {
      method: "POST",
      body: { client, remarques: "", lignes: [{ produit: doliprane.id, quantite_demandee: 100 }] },
    });
    expect(cree.status).toBe(201);
    expect(cree.corps).toMatchObject({ statut: "BROUILLON", numero: "CMD-2026-0153", montant_total: 185_000 });
    expect((await produit("PAR-1000", commercial)).stock_disponible).toBe(160);

    // La validation réserve le stock (RG-05).
    const id = cree.corps.id;
    const validee = await appel<Commande>(`/commandes/${id}/valider`, commercial, { method: "POST" });
    expect(validee.corps.lignes[0]?.quantite_reservee).toBe(100);
    expect((await produit("PAR-1000", commercial)).stock_disponible).toBe(60);

    // Préparation : le lot qui périme le plus tôt sort en premier (RG-01).
    expect((await appel(`/commandes/${id}/preparer`, magasin, { method: "POST" })).status).toBe(200);
    const bon = await appel<BonPreparation>(`/commandes/${id}/preparation`, magasin);
    expect(bon.corps.prelevements.map((p) => [p.numero_lot, p.quantite])).toEqual([
      ["LOT-2026-A184", 42],
      ["LOT-2027-B310", 58],
    ]);
    expect((await appel(`/commandes/${id}/annuler`, commercial, { method: "POST" })).status).toBe(409);

    const prete = await appel<Commande>(`/commandes/${id}/confirmer-preparation`, magasin, { method: "POST" });
    expect(prete.corps).toMatchObject({ statut: "PRETE", preparateur_nom: "Moussa Diabaté" });
    expect(prete.corps.lignes[0]?.quantite_servie).toBe(100);
    const lots = await appel<Page<Lot>>("/lots?search=LOT-2026-A184", magasin);
    expect(lots.corps.results[0]?.quantite_disponible).toBe(0);

    // Remise au livreur, puis livraison confirmée.
    const livraison = await appel<Livraison>(`/commandes/${id}/expedier`, magasin, {
      method: "POST",
      body: { livreur: LIVREUR },
    });
    expect(livraison.status).toBe(201);
    const tournee = await appel<Page<Livraison>>("/livraisons?statut=EN_COURS", livreur);
    expect(tournee.corps.results.map((l) => l.commande_numero)).toContain("CMD-2026-0153");
    await appel(`/livraisons/${livraison.corps.id}/livrer`, livreur, { method: "POST", body: { remarques: "" } });
    expect((await appel<Commande>(`/commandes/${id}`, commercial)).corps.statut).toBe("LIVREE");
  });

  it("valide avec un reliquat quand le stock ne couvre pas la demande (F-13)", async () => {
    const pharmacien = await jeton("p.koffi");
    const brouillon = base.donnees().commandes.find((c) => c.numero === "CMD-2026-0152")!;
    const validee = await appel<Commande>(`/commandes/${brouillon.id}/valider`, pharmacien, { method: "POST" });
    expect(validee.corps.lignes[0]).toMatchObject({ quantite_demandee: 120, quantite_reservee: 88 });
  });

  it("applique la table des droits (RG-10)", async () => {
    const magasin = await jeton("m.diabate");
    const creation = await appel("/commandes", magasin, { method: "POST", body: {} });
    expect(creation.status).toBe(403);

    const livreur = await jeton("s.traore");
    const brouillon = base.donnees().commandes.find((c) => c.statut === "BROUILLON")!;
    expect((await appel(`/commandes/${brouillon.id}/valider`, livreur, { method: "POST" })).status).toBe(403);

    // Un retour exige un motif.
    const enCours = base.donnees().livraisons.find((l) => l.statut === "EN_COURS")!;
    const retour = await appel(`/livraisons/${enCours.id}/retourner`, livreur, { method: "POST", body: { remarques: "" } });
    expect(retour.status).toBe(400);
  });
});
