import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { cleSession } from "./auth";
import { api } from "./client";
import type {
  FiltresUtilisateurs,
  Page,
  Utilisateur,
  UtilisateurCreation,
  UtilisateurModification,
} from "./types";

const base = ["utilisateurs"] as const;

export const utilisateursQuery = (filtres: FiltresUtilisateurs) =>
  queryOptions({
    queryKey: [...base, filtres],
    queryFn: ({ signal }) =>
      api<Page<Utilisateur>>("/utilisateurs", {
        signal,
        query: { search: filtres.search?.trim(), role: filtres.role, statut: filtres.statut },
      }),
    // Garde la liste affichée pendant qu'on tape une recherche.
    placeholderData: (precedent) => precedent,
  });

export function useCreerUtilisateur() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (donnees: UtilisateurCreation) =>
      api<Utilisateur>("/utilisateurs", { method: "POST", body: donnees }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: base }),
  });
}

export function useModifierUtilisateur() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...donnees }: UtilisateurModification & { id: string }) =>
      api<Utilisateur>(`/utilisateurs/${id}`, { method: "PATCH", body: donnees }),
    onSuccess: (modifie) => {
      void queryClient.invalidateQueries({ queryKey: base });
      // Si l'administrateur modifie son propre compte, l'en-tête suit.
      queryClient.setQueryData<Utilisateur>(cleSession, (moi) => (moi?.id === modifie.id ? modifie : moi));
    },
  });
}
