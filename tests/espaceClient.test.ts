import { setupServer } from "msw/node";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Commande, Page, ProduitCatalogue, SessionOuverte, SuiviCommandeClient } from "@/api/types";
import { base } from "@/mocks/base";
import { MOT_DE_PASSE_DEMO } from "@/mocks/donnees";
import { handlers } from "@/mocks/handlers";
import { horloge } from "@/mocks/outils";

const AUJOURDHUI = new Date("2026-11-25T10:00:00");
const PLATEAU = "00000000-0000-4000-b000-000000000001";
const CHU = "00000000-0000-4000-b000-000000000002";

const serveur = setupServer(...handlers);
const API = "http://dpci.test/api";

beforeAll(() => {
  serveur.listen({ onUnhandledFrame: "error" });
  horloge.maintenant = () => new Date(AUJOURDHUI);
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

async function envoyer(j: string) {
  const catalogue = await appel<Page<ProduitCatalogue>>("/client/catalogue", j);
  const produit = catalogue.corps.results.find((p) => p.disponibilite === "EN_STOCK")!;
  return appel<Commande>("/client/commandes", j, {
    method: "POST",
    body: { remarques: "Livraison le matin", lignes: [{ produit: produit.id, quantite_demandee: 5 }] },
  });
}

describe("faux serveur : espace client", () => {
  it("un client ne voit que ses commandes ; celle d'un autre client renvoie 404", async () => {
    const j = await jeton("pharmacie.plateau");
    const { corps } = await appel<Page<Commande>>("/client/commandes", j);
    expect(corps.results.length).toBeGreaterThan(0);
    expect(corps.results.every((c) => c.client === PLATEAU)).toBe(true);

    const autre = base.donnees().commandes.find((c) => c.client === CHU)!;
    expect(autre).toBeDefined();
    expect((await appel(`/client/commandes/${autre.id}`, j)).status).toBe(404);
  });

  it("une commande envoyée arrive en brouillon, visible par le responsable commercial", async () => {
    const j = await jeton("pharmacie.plateau");
    const { status, corps } = await envoyer(j);
    expect(status).toBe(201);
    expect(corps.statut).toBe("BROUILLON");
    expect(corps.client).toBe(PLATEAU);

    const suivi = await appel<SuiviCommandeClient>(`/client/commandes/${corps.id}`, j);
    expect(suivi.corps.commande.numero).toBe(corps.numero);
    expect(suivi.corps.livraison).toBeNull();

    const personnel = await appel<Page<Commande>>("/commandes", await jeton("a.konan"));
    expect(personnel.corps.results.some((c) => c.id === corps.id)).toBe(true);
  });

  it("l'annulation par le client n'est possible qu'au brouillon (RG-07)", async () => {
    const j = await jeton("pharmacie.plateau");
    const premiere = (await envoyer(j)).corps;
    const annulee = await appel<Commande>(`/client/commandes/${premiere.id}/annuler`, j, { method: "POST" });
    expect(annulee.status).toBe(200);
    expect(annulee.corps.statut).toBe("ANNULEE");

    const seconde = (await envoyer(j)).corps;
    expect((await appel(`/commandes/${seconde.id}/valider`, await jeton("a.konan"), { method: "POST" })).status).toBe(200);
    expect((await appel(`/client/commandes/${seconde.id}/annuler`, j, { method: "POST" })).status).toBe(409);
  });

  it("cloisonnement : le personnel n'entre pas dans l'espace client, ni le client dans la gestion", async () => {
    expect((await appel("/client/catalogue", await jeton("a.konan"))).status).toBe(403);
    expect((await appel("/commandes", await jeton("pharmacie.plateau"))).status).toBe(403);
  });

  it("le catalogue donne une tendance de disponibilité, jamais une quantité ni un lot", async () => {
    const { corps } = await appel<Page<ProduitCatalogue>>("/client/catalogue", await jeton("chu.treichville"));
    expect(corps.results.length).toBeGreaterThan(0);
    for (const p of corps.results) {
      expect(Object.keys(p).sort()).toEqual(
        ["categorie", "code", "designation", "disponibilite", "dosage", "forme", "id", "prix_unitaire"].sort(),
      );
      expect(["EN_STOCK", "SOUS_SEUIL", "RUPTURE"]).toContain(p.disponibilite);
    }
  });
});
