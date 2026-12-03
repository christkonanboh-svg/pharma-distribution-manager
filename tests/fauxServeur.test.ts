import { setupServer } from "msw/node";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Page, SessionOuverte, Utilisateur } from "@/api/types";
import { base } from "@/mocks/base";
import { MOT_DE_PASSE_DEMO } from "@/mocks/donnees";
import { handlers } from "@/mocks/handlers";

const serveur = setupServer(...handlers);
const API = "http://dpci.test/api";

beforeAll(() => serveur.listen({ onUnhandledFrame: "error" }));
afterAll(() => serveur.close());
beforeEach(() => base.reinitialiser());

async function appel(chemin: string, init: { method?: string; body?: unknown; jeton?: string } = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (init.jeton) headers.Authorization = `Token ${init.jeton}`;
  const reponse = await fetch(`${API}${chemin}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const corps: unknown = reponse.status === 204 ? null : await reponse.json();
  return { status: reponse.status, corps };
}

async function connecter(identifiant: string) {
  const { corps } = await appel("/auth/connexion", {
    method: "POST",
    body: { identifiant, mot_de_passe: MOT_DE_PASSE_DEMO },
  });
  return corps as SessionOuverte;
}

describe("faux serveur : session", () => {
  it("ouvre une session sans jamais renvoyer le mot de passe", async () => {
    const session = await connecter("A.Konan ");
    expect(session.utilisateur.role).toBe("RESPONSABLE_COMMERCIAL");
    expect(session.utilisateur).not.toHaveProperty("mot_de_passe");
    const moi = await appel("/auth/moi", { jeton: session.token });
    expect((moi.corps as Utilisateur).identifiant).toBe("a.konan");
  });

  it("refuse un mauvais mot de passe et un compte désactivé", async () => {
    const faux = await appel("/auth/connexion", { method: "POST", body: { identifiant: "a.konan", mot_de_passe: "x" } });
    expect(faux.status).toBe(400);
    const inactif = await appel("/auth/connexion", {
      method: "POST",
      body: { identifiant: "k.bamba", mot_de_passe: MOT_DE_PASSE_DEMO },
    });
    expect(inactif.status).toBe(403);
  });

  it("invalide le jeton à la déconnexion", async () => {
    const { token } = await connecter("admin");
    await appel("/auth/deconnexion", { method: "POST", jeton: token });
    expect((await appel("/auth/moi", { jeton: token })).status).toBe(401);
  });
});

describe("faux serveur : utilisateurs (RG-10)", () => {
  it("refuse la liste à un rôle autre qu'administrateur", async () => {
    const { token } = await connecter("p.koffi");
    expect((await appel("/utilisateurs", { jeton: token })).status).toBe(403);
    expect((await appel("/utilisateurs")).status).toBe(401);
  });

  it("filtre par recherche sans accents, par rôle et par statut", async () => {
    const { token } = await connecter("admin");
    const recherche = (await appel("/utilisateurs?search=diabate", { jeton: token })).corps as Page<Utilisateur>;
    expect(recherche.results.map((u) => u.identifiant)).toEqual(["m.diabate"]);
    const livreurs = (await appel("/utilisateurs?role=LIVREUR&statut=ACTIF", { jeton: token })).corps as Page<Utilisateur>;
    expect(livreurs.results.map((u) => u.identifiant)).toEqual(["s.traore"]);
  });

  it("crée un compte et signale un identifiant déjà pris", async () => {
    const { token } = await connecter("admin");
    const nouveau = {
      nom: "Fatou Cissé",
      identifiant: "f.cisse",
      email: "f.cisse@dpci.ci",
      role: "MAGASINIER",
      fonction: "Préparatrice",
      mot_de_passe: "provisoire1",
    };
    const cree = await appel("/utilisateurs", { method: "POST", body: nouveau, jeton: token });
    expect(cree.status).toBe(201);
    expect((cree.corps as Utilisateur).statut).toBe("ACTIF");

    const doublon = await appel("/utilisateurs", { method: "POST", body: nouveau, jeton: token });
    expect(doublon.status).toBe(400);
    expect(doublon.corps).toHaveProperty("identifiant");
    expect(doublon.corps).toHaveProperty("email");
  });

  it("désactive un compte, qui ne peut plus se connecter", async () => {
    const { token } = await connecter("admin");
    const yao = base.parIdentifiant("a.yao");
    const modif = await appel(`/utilisateurs/${yao?.id}`, { method: "PATCH", body: { statut: "INACTIF" }, jeton: token });
    expect((modif.corps as Utilisateur).statut).toBe("INACTIF");
    const connexion = await appel("/auth/connexion", {
      method: "POST",
      body: { identifiant: "a.yao", mot_de_passe: MOT_DE_PASSE_DEMO },
    });
    expect(connexion.status).toBe(403);
  });

  it("empêche l'administrateur de se désactiver ou de changer son rôle", async () => {
    const session = await connecter("admin");
    const id = session.utilisateur.id;
    const desactiver = await appel(`/utilisateurs/${id}`, { method: "PATCH", body: { statut: "INACTIF" }, jeton: session.token });
    expect(desactiver.status).toBe(400);
    const changerRole = await appel(`/utilisateurs/${id}`, { method: "PATCH", body: { role: "LIVREUR" }, jeton: session.token });
    expect(changerRole.status).toBe(400);
  });
});
