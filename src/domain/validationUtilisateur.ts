import { estRole } from "./roles";

/** Saisie d'un compte, telle que le formulaire la produit (tout en texte). */
export interface SaisieUtilisateur {
  nom: string;
  identifiant: string;
  email: string;
  role: string;
  fonction: string;
  /** Seulement à la création. */
  mot_de_passe?: string;
}

export type ErreursSaisie = Partial<Record<keyof SaisieUtilisateur, string>>;

const IDENTIFIANT = /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Règles communes au formulaire et au faux serveur : le client prévient,
 * le serveur décide (le futur back Django devra appliquer les mêmes).
 */
export function validerUtilisateur(saisie: SaisieUtilisateur, mode: "creation" | "modification"): ErreursSaisie {
  const erreurs: ErreursSaisie = {};
  const nom = saisie.nom.trim();
  const identifiant = saisie.identifiant.trim();
  const email = saisie.email.trim();

  if (!nom) erreurs.nom = "Indiquez le nom complet.";
  else if (nom.length > 80) erreurs.nom = "80 caractères au plus.";

  if (mode === "creation") {
    if (!identifiant) erreurs.identifiant = "Indiquez un identifiant.";
    else if (identifiant.length < 3 || identifiant.length > 30) erreurs.identifiant = "Entre 3 et 30 caractères.";
    else if (!IDENTIFIANT.test(identifiant))
      erreurs.identifiant = "Minuscules, chiffres, points ou tirets (ex. a.konan).";

    const mdp = saisie.mot_de_passe ?? "";
    if (!mdp) erreurs.mot_de_passe = "Indiquez un mot de passe provisoire.";
    else if (mdp.length < 8) erreurs.mot_de_passe = "8 caractères au moins.";
  }

  if (!email) erreurs.email = "Indiquez une adresse e-mail.";
  else if (!EMAIL.test(email)) erreurs.email = "Adresse e-mail invalide.";

  if (!estRole(saisie.role)) erreurs.role = "Choisissez un rôle.";

  if (saisie.fonction.trim().length > 60) erreurs.fonction = "60 caractères au plus.";

  return erreurs;
}
