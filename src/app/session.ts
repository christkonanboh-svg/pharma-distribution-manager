import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { seDeconnecter, sessionQuery } from "@/api/auth";
import type { Utilisateur } from "@/api/types";
import { role } from "@/domain/roles";

/**
 * Utilisateur connecté. Ne s'utilise que sous une route gardée : la garde a déjà
 * chargé la session dans le cache, la lecture est donc immédiate.
 */
export function useMoi(): Utilisateur {
  return useSuspenseQuery(sessionQuery).data;
}

/** Intitulé à afficher sous le nom : la fonction si elle existe, sinon le rôle. */
export function intitule(u: Pick<Utilisateur, "fonction" | "role">): string {
  return u.fonction.trim() || role[u.role].label;
}

export function useDeconnexion() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [enCours, setEnCours] = useState(false);

  async function deconnecter() {
    setEnCours(true);
    await seDeconnecter();
    // On quitte d'abord les écrans protégés, puis on vide le cache.
    await router.navigate({ to: "/connexion", search: {} });
    queryClient.clear();
    setEnCours(false);
  }

  return { deconnecter, enCours };
}
