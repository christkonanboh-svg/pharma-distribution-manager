import { describe, expect, it } from "vitest";
import { allEntries } from "@/app/navigation";
import { accesEcrans, aLeDroit, ecranDAccueil, peutOuvrir } from "@/domain/permissions";
import { rolesInternes } from "@/domain/roles";

describe("table des droits (RG-10)", () => {
  it("couvre exactement les écrans de la navigation", () => {
    expect(Object.keys(accesEcrans).sort()).toEqual(allEntries.map((e) => e.path).sort());
  });

  it("réserve la gestion des comptes à l'administrateur", () => {
    expect(peutOuvrir("ADMINISTRATEUR", "/utilisateurs")).toBe(true);
    for (const r of rolesInternes.filter((r) => r !== "ADMINISTRATEUR")) {
      expect(peutOuvrir(r, "/utilisateurs")).toBe(false);
    }
  });

  it("ne donne aucun écran de gestion à un client", () => {
    expect(ecranDAccueil("CLIENT")).toBeNull();
    expect(peutOuvrir("CLIENT", "/commandes")).toBe(false);
  });

  it("refuse un chemin inconnu", () => {
    expect(peutOuvrir("ADMINISTRATEUR", "/inconnu")).toBe(false);
  });

  it("donne un écran d'accueil à chaque rôle du personnel", () => {
    for (const r of rolesInternes) expect(ecranDAccueil(r)).toBe("/tableau-de-bord");
  });

  it("limite les actions sensibles aux rôles autorisés", () => {
    expect(aLeDroit("PHARMACIEN", "rappels.declencher")).toBe(true);
    expect(aLeDroit("MAGASINIER", "rappels.declencher")).toBe(false);
    expect(aLeDroit("RESPONSABLE_COMMERCIAL", "commandes.valider")).toBe(true);
    expect(aLeDroit("LIVREUR", "commandes.valider")).toBe(false);
    expect(aLeDroit("MAGASINIER", "stock.ajuster")).toBe(true);
    expect(aLeDroit("RESPONSABLE_COMMERCIAL", "stock.ajuster")).toBe(false);
  });
});
