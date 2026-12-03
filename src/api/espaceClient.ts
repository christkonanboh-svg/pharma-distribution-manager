import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";
import type { Commande, CommandeClientSaisie, EspaceClient, Filtres, Page, ProduitCatalogue, SuiviCommandeClient } from "./types";

/** Espace client : le serveur déduit le client du jeton, aucune requête ne le nomme. */

export const espaceClientQuery = queryOptions({
  queryKey: ["client", "moi"],
  queryFn: ({ signal }) => api<EspaceClient>("/client/moi", { signal }),
  staleTime: 5 * 60_000,
});

export const catalogueQuery = (filtres: Filtres = {}) =>
  queryOptions({
    queryKey: ["client", "catalogue", filtres],
    queryFn: ({ signal }) => api<Page<ProduitCatalogue>>("/client/catalogue", { signal, query: filtres }),
    placeholderData: (precedent) => precedent,
  });

export const mesCommandesQuery = queryOptions({
  queryKey: ["client", "commandes"],
  queryFn: ({ signal }) => api<Page<Commande>>("/client/commandes", { signal }),
});

export const suiviCommandeQuery = (id: string) =>
  queryOptions({
    queryKey: ["client", "commandes", id],
    queryFn: ({ signal }) => api<SuiviCommandeClient>(`/client/commandes/${id}`, { signal }),
  });

function useInvalider() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["client"] });
}

export function useEnvoyerCommande() {
  const invalider = useInvalider();
  return useMutation({
    mutationFn: (donnees: CommandeClientSaisie) => api<Commande>("/client/commandes", { method: "POST", body: donnees }),
    onSuccess: invalider,
  });
}

export function useAnnulerMaCommande() {
  const invalider = useInvalider();
  return useMutation({
    mutationFn: (id: string) => api<Commande>(`/client/commandes/${id}/annuler`, { method: "POST" }),
    onSuccess: invalider,
  });
}
