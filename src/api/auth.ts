import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { api, ApiErreur, jeton } from "./client";
import type { Connexion, SessionOuverte, Utilisateur } from "./types";

export const cleSession = ["auth", "moi"] as const;

export const sessionQuery = queryOptions({
  queryKey: cleSession,
  queryFn: ({ signal }) => api<Utilisateur>("/auth/moi", { signal }),
  staleTime: 5 * 60_000,
  retry: false,
});

/**
 * Utilisateur connecté, ou `null` s'il n'y a pas de session valide.
 * Appelé par la garde des routes avant chaque navigation (cache de 5 min).
 */
export async function chargerSession(queryClient: QueryClient): Promise<Utilisateur | null> {
  if (!jeton.lire()) return null;
  try {
    return await queryClient.ensureQueryData(sessionQuery);
  } catch (e) {
    if (e instanceof ApiErreur && e.status === 401) {
      queryClient.removeQueries({ queryKey: cleSession });
      return null;
    }
    throw e;
  }
}

export async function seConnecter(queryClient: QueryClient, identifiants: Connexion): Promise<Utilisateur> {
  const session = await api<SessionOuverte>("/auth/connexion", { method: "POST", body: identifiants });
  jeton.ecrire(session.token);
  queryClient.setQueryData(cleSession, session.utilisateur);
  return session.utilisateur;
}

/**
 * Ferme la session côté serveur puis efface le jeton. Le cache est vidé par
 * l'appelant une fois sorti des écrans protégés, pour qu'aucun écran encore
 * affiché ne relance une requête sans jeton.
 */
export async function seDeconnecter(): Promise<void> {
  try {
    await api<void>("/auth/deconnexion", { method: "POST" });
  } catch {
    // Même si le serveur ne répond pas, la session locale est fermée.
  } finally {
    jeton.effacer();
  }
}
