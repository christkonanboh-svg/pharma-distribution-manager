import { describe, expect, it } from "vitest";
import { validerUtilisateur, type SaisieUtilisateur } from "@/domain/validationUtilisateur";

const valide: SaisieUtilisateur = {
  nom: "Awa Yao",
  identifiant: "a.yao",
  email: "a.yao@dpci.ci",
  role: "MAGASINIER",
  fonction: "Préparatrice",
  mot_de_passe: "provisoire1",
};

describe("validerUtilisateur", () => {
  it("accepte une saisie complète", () => {
    expect(validerUtilisateur(valide, "creation")).toEqual({});
  });

  it("exige nom, identifiant, e-mail, rôle et mot de passe à la création", () => {
    const erreurs = validerUtilisateur(
      { nom: " ", identifiant: "", email: "", role: "", fonction: "", mot_de_passe: "" },
      "creation",
    );
    expect(Object.keys(erreurs).sort()).toEqual(["email", "identifiant", "mot_de_passe", "nom", "role"]);
  });

  it("refuse un identifiant mal formé", () => {
    for (const identifiant of ["A.Konan", "a..konan", "a konan", "ab", ".konan"]) {
      expect(validerUtilisateur({ ...valide, identifiant }, "creation").identifiant).toBeDefined();
    }
  });

  it("refuse un mot de passe trop court et une adresse invalide", () => {
    const erreurs = validerUtilisateur({ ...valide, mot_de_passe: "court", email: "a.yao@dpci" }, "creation");
    expect(erreurs.mot_de_passe).toBeDefined();
    expect(erreurs.email).toBeDefined();
  });

  it("ignore identifiant et mot de passe en modification", () => {
    expect(validerUtilisateur({ ...valide, identifiant: "", mot_de_passe: undefined }, "modification")).toEqual({});
  });
});
