import { setupServer } from "msw/node";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { InventaireResultat, Lot, MouvementStock, Page, SessionOuverte } from "@/api/types";
import { base } from "@/mocks/base";
import { MOT_DE_PASSE_DEMO } from "@/mocks/donnees";
import { handlers } from "@/mocks/handlers";
import { horloge } from "@/mocks/outils";

const serveur = setupServer(...handlers);
const API = "http://dpci.test/api";

beforeAll(() => {
  serveur.listen({ onUnhandledFrame: "error" });
  // Le jeu de démonstration décrit la situation au 25 novembre 2026.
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

async function lot(numero: string, j: string) {
  const { corps } = await appel<Page<Lot>>(`/lots?search=${numero}`, j);
  const trouve = corps.results.find((l) => l.numero_lot === numero);
  if (!trouve) throw new Error(`Lot ${numero} absent`);
  return trouve;
}

describe("faux serveur : inventaires (F-21, F-22, RG-06)", () => {
  it("un écart devient un mouvement AJUSTEMENT et corrige la quantité", async () => {
    const j = await jeton("m.diabate");
    const avant = await lot("LOT-2027-B310", j);
    const { status, corps } = await appel<InventaireResultat>("/inventaires", j, {
      method: "POST",
      body: { lignes: [{ lot: avant.id, quantite_comptee: avant.quantite_disponible - 3, motif: "Casse" }] },
    });
    expect(status).toBe(201);
    expect(corps).toMatchObject({ lots_comptes: 1, ajustements: 1 });
    expect((await lot("LOT-2027-B310", j)).quantite_disponible).toBe(avant.quantite_disponible - 3);
    const { corps: mouvements } = await appel<MouvementStock[]>(`/lots/${avant.id}/mouvements`, j);
    expect(mouvements[0]).toMatchObject({ type: "AJUSTEMENT", quantite: -3, motif: "Inventaire : Casse" });
  });

  it("refuse un écart sans raison et un rôle sans droit", async () => {
    const m = await jeton("m.diabate");
    const l = await lot("LOT-2027-B310", m);
    const sansRaison = await appel("/inventaires", m, { method: "POST", body: { lignes: [{ lot: l.id, quantite_comptee: 0, motif: "" }] } });
    expect(sansRaison.status).toBe(400);
    const livreur = await jeton("s.traore");
    const interdit = await appel("/inventaires", livreur, { method: "POST", body: { lignes: [{ lot: l.id, quantite_comptee: 1, motif: "Casse" }] } });
    expect(interdit.status).toBe(403);
  });

  it("retirer un lot sort toute la quantité restante par un RETRAIT", async () => {
    const j = await jeton("p.koffi");
    const l = await lot("LOT-2027-B310", j);
    const { status } = await appel<Lot>(`/lots/${l.id}/statut`, j, { method: "POST", body: { statut: "RETIRE", motif: "Endommagé" } });
    expect(status).toBe(200);
    const apres = await lot("LOT-2027-B310", j);
    expect(apres).toMatchObject({ statut: "RETIRE", quantite_disponible: 0 });
  });
});
