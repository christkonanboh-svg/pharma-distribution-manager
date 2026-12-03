import { setupServer } from "msw/node";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Alerte, FicheTracabilite, Page, RappelLot, SessionOuverte, TableauDeBord } from "@/api/types";
import { calculerAlertes } from "@/domain/alertes";
import { base } from "@/mocks/base";
import { MOT_DE_PASSE_DEMO } from "@/mocks/donnees";
import { handlers } from "@/mocks/handlers";
import { quantiteLot } from "@/mocks/handlersStock";
import { horloge } from "@/mocks/outils";

const AUJOURDHUI = new Date("2026-11-25T10:00:00");

describe("règles d'alerte", () => {
  const lot = (id: string, date_peremption: string, quantite: number, statut: "DISPONIBLE" | "RETIRE" = "DISPONIBLE") => ({
    id,
    numero_lot: id,
    produit: "p",
    produit_designation: "Produit",
    date_peremption,
    statut,
    quantite,
  });

  it("RG-03 : péremption proche, lot périmé ; un lot vide ou retiré n'alerte plus", () => {
    const alertes = calculerAlertes(
      [
        lot("proche", "2026-12-07", 42),
        lot("perime", "2026-11-20", 98),
        lot("loin", "2027-09-30", 200),
        lot("vide", "2026-12-01", 0),
        lot("retire", "2026-10-31", 18, "RETIRE"),
      ],
      [],
      AUJOURDHUI,
    );
    expect(alertes.map((a) => [a.lot, a.niveau])).toEqual([
      ["perime", "CRITIQUE"],
      ["proche", "ATTENTION"],
    ]);
  });

  it("RG-04 : rupture puis sous le seuil ; un produit inactif est ignoré", () => {
    const produit = (id: string, disponible: number, actif = true) => ({ id, code: id, designation: id, disponible, seuil: 50, actif });
    const alertes = calculerAlertes([], [produit("ok", 80), produit("bas", 20), produit("vide", 0), produit("off", 0, false)], AUJOURDHUI);
    expect(alertes.map((a) => [a.produit, a.niveau])).toEqual([
      ["vide", "CRITIQUE"],
      ["bas", "ATTENTION"],
    ]);
  });
});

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

const lotNumero = (numero: string) => base.donnees().lots.find((l) => l.numero_lot === numero)!;

describe("faux serveur : alertes, traçabilité, rappels", () => {
  it("calcule les alertes du jeu de démo et mémorise celles qui sont traitées", async () => {
    const j = await jeton("m.diabate");
    const { corps } = await appel<Page<Alerte>>("/alertes", j);
    const parLot = (numero: string) => corps.results.find((a) => a.numero_lot === numero);
    expect(parLot("LOT-2026-C041")?.niveau).toBe("CRITIQUE");
    expect(parLot("LOT-2026-A184")?.niveau).toBe("ATTENTION");
    expect(parLot("LOT-2026-F032")).toBeUndefined();

    const cle = parLot("LOT-2026-A184")!.cle;
    expect((await appel("/alertes/traiter", j, { method: "POST", body: { cle } })).status).toBe(200);
    const actives = await appel<Page<Alerte>>("/alertes", j);
    expect(actives.corps.results.some((a) => a.cle === cle)).toBe(false);
    const traitees = await appel<Page<Alerte>>("/alertes?statut=TRAITEE", j);
    expect(traitees.corps.results.find((a) => a.cle === cle)?.traitee_par_nom).toBe("Moussa Diabaté");

    // Le livreur n'a pas accès aux alertes.
    expect((await appel("/alertes/traiter", await jeton("s.traore"), { method: "POST", body: { cle } })).status).toBe(403);
  });

  it("RG-08 : le rappel retire le lot, liste les clients livrés et se clôt une fois tous prévenus", async () => {
    const pharmacien = await jeton("p.koffi");
    const lot = lotNumero("LOT-2026-A184");
    const restant = quantiteLot(lot.id);
    expect(restant).toBeGreaterThan(0);

    const avant = await appel<FicheTracabilite>(`/tracabilite/lots/${lot.id}`, pharmacien);
    expect(avant.corps.clients.length).toBeGreaterThan(0);

    // Seul le pharmacien déclenche un rappel.
    const refus = await appel("/rappels", await jeton("m.diabate"), { method: "POST", body: { lot: lot.id, motif: "Défaut" } });
    expect(refus.status).toBe(403);

    const { status, corps: rappel } = await appel<RappelLot>("/rappels", pharmacien, {
      method: "POST",
      body: { lot: lot.id, motif: "Défaut de conditionnement" },
    });
    expect(status).toBe(201);
    expect(rappel.quantite_retiree).toBe(restant);
    expect(rappel.statut).toBe("EN_COURS");
    expect(quantiteLot(lot.id)).toBe(0);
    expect(lotNumero("LOT-2026-A184").statut).toBe("RETIRE");
    const retrait = base.donnees().mouvements.find((m) => m.lot === lot.id && m.type === "RETRAIT");
    expect(retrait?.motif).toBe("Rappel : Défaut de conditionnement");

    // Un lot retiré n'alerte plus, et ne peut pas être rappelé deux fois.
    const alertes = await appel<Page<Alerte>>("/alertes", pharmacien);
    expect(alertes.corps.results.some((a) => a.lot === lot.id)).toBe(false);
    expect((await appel("/rappels", pharmacien, { method: "POST", body: { lot: lot.id, motif: "Encore" } })).status).toBe(409);

    let dernier = rappel;
    for (const c of rappel.clients) {
      dernier = (await appel<RappelLot>(`/rappels/${rappel.id}/clients/${c.id}/notifier`, pharmacien, { method: "POST" })).corps;
    }
    expect(dernier.statut).toBe("CLOTURE");
    const fiche = await appel<FicheTracabilite>(`/tracabilite/lots/${lot.id}`, pharmacien);
    expect(fiche.corps.rappel?.statut).toBe("CLOTURE");
  });

  it("le tableau de bord ne montre au livreur que ses propres tournées", async () => {
    const livreur = await jeton("s.traore");
    const { corps } = await appel<TableauDeBord>("/tableau-de-bord", livreur);
    expect(corps.mes_livraisons.every((l) => l.livreur_nom === "Serge Traoré")).toBe(true);
    expect(corps.dernieres_commandes).toHaveLength(5);
  });

  it("le tableau de bord donne les répartitions des camemberts, cohérentes avec les indicateurs", async () => {
    const admin = await jeton("admin");
    const { corps } = await appel<TableauDeBord>("/tableau-de-bord", admin);
    const n = (statut: string) => corps.repartition.commandes.find((c) => c.statut === statut)?.n;
    expect(n("BROUILLON")).toBe(corps.indicateurs.brouillons);
    expect(n("PRETE")).toBe(corps.indicateurs.pretes);
    expect(corps.repartition.commandes.some((c) => (c.statut as string) === "ANNULEE")).toBe(false);
    expect(corps.repartition.peremption.map((p) => p.code)).toEqual(["CONFORME", "A_SURVEILLER", "PERIME"]);
  });
});
