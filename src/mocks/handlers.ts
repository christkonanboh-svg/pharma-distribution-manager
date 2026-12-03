import { delay, http, HttpResponse } from "msw";
import type {
  Connexion,
  SessionOuverte,
  Utilisateur,
  UtilisateurCreation,
  UtilisateurModification,
} from "@/api/types";
import { estRole } from "@/domain/roles";
import { validerUtilisateur } from "@/domain/validationUtilisateur";
import { base } from "./base";
import type { CompteStocke } from "./donnees";
import { handlersCommandes } from "./handlersCommandes";
import { handlersClient } from "./handlersClient";
import { handlersQualite } from "./handlersQualite";
import { handlersStock } from "./handlersStock";
import { authentifier, autoriser, corpsJson, correspond, erreur, erreursChamps, jetonDe, page } from "./outils";

/**
 * Faux serveur calqué sur la future API Django REST Framework.
 * Le préfixe « * » fait correspondre les chemins quel que soit l'hôte
 * (navigateur comme tests sous Node).
 */

function publier({ mot_de_passe: _, client: __, ...utilisateur }: CompteStocke): Utilisateur {
  return utilisateur;
}

export const handlers = [
  /* ---------- Session ---------- */

  http.post("*/api/auth/connexion", async ({ request }) => {
    await delay();
    const corps = await corpsJson<Connexion>(request);
    const compte = base.parIdentifiant(corps.identifiant ?? "");
    if (!compte || compte.mot_de_passe !== corps.mot_de_passe) {
      return erreur(400, "Identifiant ou mot de passe incorrect.");
    }
    if (compte.statut !== "ACTIF") {
      return erreur(403, "Ce compte est désactivé. Contactez l’administrateur.");
    }
    base.modifier(compte.id, { derniere_connexion: new Date().toISOString() });
    const reponse: SessionOuverte = { token: base.ouvrirSession(compte.id), utilisateur: publier(compte) };
    return HttpResponse.json(reponse);
  }),

  http.post("*/api/auth/deconnexion", ({ request }) => {
    const jeton = jetonDe(request);
    if (jeton) base.fermerSession(jeton);
    return new HttpResponse(null, { status: 204 });
  }),

  http.get("*/api/auth/moi", ({ request }) => {
    const moi = authentifier(request);
    if (moi instanceof Response) return moi;
    return HttpResponse.json(publier(moi));
  }),

  /* ---------- Utilisateurs (F-02, F-03 ; RG-10 : administrateur seulement) ---------- */

  http.get("*/api/utilisateurs", async ({ request }) => {
    await delay();
    const moi = autoriser(request, "utilisateurs.gerer");
    if (moi instanceof Response) return moi;

    const params = new URL(request.url).searchParams;
    const recherche = params.get("search") ?? "";
    const role = params.get("role");
    const statut = params.get("statut");

    const results = base
      .comptes()
      .filter((c) => !role || c.role === role)
      .filter((c) => !statut || c.statut === statut)
      .filter((c) => correspond(recherche, c.nom, c.identifiant, c.email, c.fonction))
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr"))
      .map(publier);

    return HttpResponse.json(page(results));
  }),

  http.post("*/api/utilisateurs", async ({ request }) => {
    await delay();
    const moi = autoriser(request, "utilisateurs.gerer");
    if (moi instanceof Response) return moi;

    const corps = await corpsJson<UtilisateurCreation>(request);
    const saisie = {
      nom: corps.nom ?? "",
      identifiant: (corps.identifiant ?? "").trim().toLowerCase(),
      email: (corps.email ?? "").trim().toLowerCase(),
      role: corps.role ?? "",
      fonction: corps.fonction ?? "",
      mot_de_passe: corps.mot_de_passe ?? "",
    };
    const erreurs: Record<string, string> = { ...validerUtilisateur(saisie, "creation") };
    if (!erreurs.identifiant && base.parIdentifiant(saisie.identifiant)) erreurs.identifiant = "Cet identifiant est déjà pris.";
    if (!erreurs.email && base.comptes().some((c) => c.email === saisie.email)) erreurs.email = "Adresse déjà utilisée par un autre compte.";
    if (Object.keys(erreurs).length > 0 || !estRole(saisie.role)) return erreursChamps(erreurs);

    const compte: CompteStocke = {
      id: crypto.randomUUID(),
      identifiant: saisie.identifiant,
      nom: saisie.nom.trim(),
      email: saisie.email,
      role: saisie.role,
      fonction: saisie.fonction.trim(),
      statut: "ACTIF",
      date_creation: new Date().toISOString(),
      derniere_connexion: null,
      mot_de_passe: saisie.mot_de_passe,
    };
    base.ajouter(compte);
    return HttpResponse.json(publier(compte), { status: 201 });
  }),

  http.patch("*/api/utilisateurs/:id", async ({ request, params }) => {
    await delay();
    const moi = autoriser(request, "utilisateurs.gerer");
    if (moi instanceof Response) return moi;

    const cible = base.parId(String(params.id));
    if (!cible) return erreur(404, "Compte introuvable.");

    const corps = await corpsJson<UtilisateurModification>(request);
    const suivant = {
      nom: corps.nom ?? cible.nom,
      identifiant: cible.identifiant,
      email: (corps.email ?? cible.email).trim().toLowerCase(),
      role: corps.role ?? cible.role,
      fonction: corps.fonction ?? cible.fonction,
      statut: corps.statut ?? cible.statut,
    };

    // Un administrateur ne peut pas se retirer lui-même l'accès à l'administration.
    if (cible.id === moi.id && (suivant.statut !== "ACTIF" || suivant.role !== moi.role)) {
      return erreur(400, "Vous ne pouvez ni désactiver votre propre compte ni changer votre rôle.");
    }

    const erreurs: Record<string, string> = { ...validerUtilisateur(suivant, "modification") };
    if (suivant.statut !== "ACTIF" && suivant.statut !== "INACTIF") erreurs.statut = "Statut inconnu.";
    if (!erreurs.email && base.comptes().some((c) => c.email === suivant.email && c.id !== cible.id)) {
      erreurs.email = "Adresse déjà utilisée par un autre compte.";
    }
    if (Object.keys(erreurs).length > 0 || !estRole(suivant.role)) return erreursChamps(erreurs);

    const modifie = base.modifier(cible.id, {
      nom: suivant.nom.trim(),
      email: suivant.email,
      role: suivant.role,
      fonction: suivant.fonction.trim(),
      statut: suivant.statut,
    });
    return HttpResponse.json(publier(modifie ?? cible));
  }),

  ...handlersStock,
  ...handlersCommandes,
  ...handlersQualite,
  ...handlersClient,
];
