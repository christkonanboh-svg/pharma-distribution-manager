import type { Role } from "./roles";

/**
 * RG-10 : une seule table des droits, lue à la fois par la garde des routes,
 * par le filtre de la navigation et par le faux serveur (MSW). Les trois ne
 * peuvent donc pas se contredire.
 */

const A = "ADMINISTRATEUR";
const C = "RESPONSABLE_COMMERCIAL";
const M = "MAGASINIER";
const L = "LIVREUR";
const P = "PHARMACIEN";

/** Écrans de l'application de gestion et rôles qui peuvent les ouvrir. */
export const accesEcrans = {
  "/tableau-de-bord": [A, C, M, L, P],
  "/alertes": [A, C, M, P],
  "/rapports": [A, C, P],
  "/commandes": [A, C, M, P],
  "/clients": [A, C, P],
  "/preparation": [A, M, P],
  "/livraisons": [A, C, M, L],
  "/retours": [A, M, L, P],
  "/stock": [A, C, M, P],
  "/reception": [A, M, P],
  "/inventaires": [A, M, P],
  "/tracabilite": [A, M, P],
  "/rappels": [A, P],
  "/produits": [A, C, M, P],
  "/fournisseurs": [A, M, P],
  "/utilisateurs": [A],
  "/parametres": [A],
  "/journal": [A, P],
} as const satisfies Record<string, readonly Role[]>;

export type CheminEcran = keyof typeof accesEcrans;

/** Actions sensibles citées par RG-10 (méthode `aLeDroit(action)` de `Utilisateur`). */
export const droitsActions = {
  "utilisateurs.gerer": [A],
  "referentiels.gerer": [A, M, P],
  "clients.gerer": [A, C],
  "stock.receptionner": [M, P],
  "commandes.creer": [A, C],
  "commandes.valider": [C, P],
  "commandes.annuler": [A, C],
  "preparation.realiser": [M, P],
  "livraisons.expedier": [A, M],
  "livraisons.confirmer": [A, L],
  "stock.ajuster": [M, P],
  "rappels.declencher": [P],
  "rappels.notifier": [A, P],
  "alertes.traiter": [A, C, M, P],
} as const satisfies Record<string, readonly Role[]>;

export type Action = keyof typeof droitsActions;

export function peutOuvrir(role: Role, chemin: string): boolean {
  const autorises: readonly Role[] | undefined = accesEcrans[chemin as CheminEcran];
  return autorises?.includes(role) ?? false;
}

export function aLeDroit(role: Role, action: Action): boolean {
  const autorises: readonly Role[] = droitsActions[action];
  return autorises.includes(role);
}

/** Premier écran accessible : là où l'on arrive après la connexion. */
export function ecranDAccueil(role: Role): CheminEcran | null {
  const chemins = Object.keys(accesEcrans) as CheminEcran[];
  return chemins.find((c) => peutOuvrir(role, c)) ?? null;
}
