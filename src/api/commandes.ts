import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";
import type { BonPreparation, Commande, CommandeSaisie, Disponibilite, Filtres, Livraison, Page } from "./types";

/**
 * Commandes, préparation et livraisons. Toute action qui change un statut
 * touche aussi le stock (réservation, sorties) : on invalide donc les familles
 * de données concernées.
 */

export const commandesQuery = (filtres: Filtres = {}) =>
  queryOptions({
    queryKey: ["commandes", filtres],
    queryFn: ({ signal }) => api<Page<Commande>>("/commandes", { signal, query: filtres }),
    placeholderData: (precedent) => precedent,
  });

export const commandeQuery = (id: string) =>
  queryOptions({
    queryKey: ["commandes", "detail", id],
    queryFn: ({ signal }) => api<Commande>(`/commandes/${id}`, { signal }),
  });

export const preparationQuery = (id: string) =>
  queryOptions({
    queryKey: ["commandes", "preparation", id],
    queryFn: ({ signal }) => api<BonPreparation>(`/commandes/${id}/preparation`, { signal }),
  });

export const livraisonsQuery = (filtres: Filtres = {}) =>
  queryOptions({
    queryKey: ["livraisons", filtres],
    queryFn: ({ signal }) => api<Page<Livraison>>("/livraisons", { signal, query: filtres }),
    placeholderData: (precedent) => precedent,
  });

export const livreursQuery = queryOptions({
  queryKey: ["livreurs"],
  queryFn: ({ signal }) => api<{ id: string; nom: string }[]>("/livreurs", { signal }),
});

export function verifierDisponibilite(lignes: CommandeSaisie["lignes"], signal?: AbortSignal) {
  return api<Disponibilite[]>("/commandes/disponibilite", { method: "POST", body: { lignes }, signal });
}

function useInvalider() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      ["commandes", "livraisons", "produits", "lots", "alertes", "tableau-de-bord"].map((cle) => queryClient.invalidateQueries({ queryKey: [cle] })),
    );
}

export function useEnregistrerCommande() {
  const invalider = useInvalider();
  return useMutation({
    mutationFn: ({ id, ...donnees }: CommandeSaisie & { id?: string }) =>
      id
        ? api<Commande>(`/commandes/${id}`, { method: "PATCH", body: donnees })
        : api<Commande>("/commandes", { method: "POST", body: donnees }),
    onSuccess: invalider,
  });
}

export type ActionCommande = "valider" | "annuler" | "preparer" | "confirmer-preparation";

export function useActionCommande() {
  const invalider = useInvalider();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: ActionCommande }) =>
      api<Commande>(`/commandes/${id}/${action}`, { method: "POST" }),
    onSuccess: invalider,
  });
}

export function useExpedier() {
  const invalider = useInvalider();
  return useMutation({
    mutationFn: ({ id, livreur }: { id: string; livreur: string }) =>
      api<Livraison>(`/commandes/${id}/expedier`, { method: "POST", body: { livreur } }),
    onSuccess: invalider,
  });
}

export function useCloturerLivraison() {
  const invalider = useInvalider();
  return useMutation({
    mutationFn: ({ id, issue, remarques }: { id: string; issue: "livrer" | "retourner"; remarques: string }) =>
      api<Livraison>(`/livraisons/${id}/${issue}`, { method: "POST", body: { remarques } }),
    onSuccess: invalider,
  });
}
