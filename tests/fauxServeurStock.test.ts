import { setupServer } from "msw/node";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Lot, Page, Produit, SessionOuverte } from "@/api/types";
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

async function produit(code: string, j: string) {
  const { corps } = await appel<Page<Produit>>(`/produits?search=${code}&actif=`, j);
  const trouve = corps.results.find((p) => p.code === code);
  if (!trouve) throw new Error(`Produit ${code} absent`);
  return trouve;
}

describe("faux serveur : stock", () => {
  it("calcule le disponible : périmé, quarantaine, retrait et réservations exclus (RG-05)", async () => {
    const j = await jeton("m.diabate");
    expect(await produit("PAR-1000", j)).toMatchObject({ stock_disponible: 160, etat_stock: "EN_STOCK" });
    expect(await produit("AMO-500", j)).toMatchObject({ stock_disponible: 8, etat_stock: "SOUS_SEUIL" });
    expect(await produit("ART-020", j)).toMatchObject({ stock_disponible: 0, etat_stock: "RUPTURE" });
    expect(await produit("SER-09", j)).toMatchObject({ stock_disponible: 88, etat_stock: "SOUS_SEUIL" });
  });

  it("renvoie PERIME pour un lot dont la date est passée (RG-02)", async () => {
    const j = await jeton("p.koffi");
    const { corps } = await appel<Page<Lot>>("/lots?statut=PERIME", j);
    expect(corps.results.map((l) => l.numero_lot)).toEqual(["LOT-2026-C041"]);
  });

  it("une réception crée le lot, son mouvement d'entrée et augmente le stock", async () => {
    const j = await jeton("m.diabate");
    const amox = await produit("AMO-500", j);
    const fournisseur = base.donnees().fournisseurs[0]!.id;
    const corps = {
      produit: amox.id,
      fournisseur,
      numero_lot: "lot-2028-x001",
      date_fabrication: "2026-10-01",
      date_peremption: "2028-10-01",
      quantite_recue: 100,
      emplacement: "b-04",
      quarantaine: false,
    };
    const recu = await appel<Lot>("/receptions", j, { method: "POST", body: corps });
    expect(recu.status).toBe(201);
    expect(recu.corps).toMatchObject({ numero_lot: "LOT-2028-X001", statut: "DISPONIBLE", quantite_disponible: 100 });
    expect((await produit("AMO-500", j)).stock_disponible).toBe(108);

    const mouvements = await appel<{ type: string; utilisateur_nom: string }[]>(`/lots/${recu.corps.id}/mouvements`, j);
    expect(mouvements.corps).toEqual([expect.objectContaining({ type: "ENTREE", utilisateur_nom: "Moussa Diabaté" })]);

    const doublon = await appel<Record<string, string[]>>("/receptions", j, { method: "POST", body: corps });
    expect(doublon.status).toBe(400);
    expect(doublon.corps.numero_lot).toBeDefined();
  });

  it("un lot reçu en quarantaine n'entre pas dans le stock vendable", async () => {
    const j = await jeton("p.koffi");
    const art = await produit("ART-020", j);
    const recu = await appel<Lot>("/receptions", j, {
      method: "POST",
      body: {
        produit: art.id,
        fournisseur: base.donnees().fournisseurs[1]!.id,
        numero_lot: "LOT-Q-01",
        date_fabrication: null,
        date_peremption: "2028-01-31",
        quantite_recue: 50,
        emplacement: "",
        quarantaine: true,
      },
    });
    expect(recu.corps.statut).toBe("QUARANTAINE");
    expect((await produit("ART-020", j)).stock_disponible).toBe(0);
  });

  it("applique la table des droits (RG-10)", async () => {
    const admin = await jeton("admin");
    const reception = await appel("/receptions", admin, { method: "POST", body: {} });
    expect(reception.status).toBe(403);

    const commercial = await jeton("a.konan");
    const nouveauProduit = await appel("/produits", commercial, { method: "POST", body: {} });
    expect(nouveauProduit.status).toBe(403);
    const client = await appel<{ code: string }>("/clients", commercial, {
      method: "POST",
      body: { nom: "Pharmacie Test", type: "PHARMACIE", telephone: "+225 07 00 00 00 00", adresse: "Cocody" },
    });
    expect(client.status).toBe(201);
    expect(client.corps.code).toBe("CLI-0006");

    const compteClient = await jeton("pharmacie.plateau");
    expect((await appel("/lots", compteClient)).status).toBe(403);
  });
});
