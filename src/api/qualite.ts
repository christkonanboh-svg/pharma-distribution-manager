import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";
import type { Alerte, FicheTracabilite, Filtres, Page, RappelLot, TableauDeBord } from "./types";

/**
 * Alertes, traçabilité, rappels de lots et tableau de bord. Un rappel retire un
 * lot du stock : il invalide donc aussi les lots, les produits et les alertes.
 */

export const alertesQuery = (filtres: Filtres = {}) =>
  queryOptions({
    queryKey: ["alertes", filtres],
    queryFn: ({ signal }) => api<Page<Alerte>>("/alertes", { signal, query: filtres }),
    placeholderData: (precedent) => precedent,
  });

export const ficheLotQuery = (lotId: string) =>
  queryOptions({
    queryKey: ["tracabilite", lotId],
    queryFn: ({ signal }) => api<FicheTracabilite>(`/tracabilite/lots/${lotId}`, { signal }),
  });

export const rappelsQuery = queryOptions({
  queryKey: ["rappels"],
  queryFn: ({ signal }) => api<Page<RappelLot>>("/rappels", { signal }),
});

export const tableauDeBordQuery = queryOptions({
  queryKey: ["tableau-de-bord"],
  queryFn: ({ signal }) => api<TableauDeBord>("/tableau-de-bord", { signal }),
});

function useInvalider(...cles: string[]) {
  const queryClient = useQueryClient();
  return () => Promise.all(cles.map((cle) => queryClient.invalidateQueries({ queryKey: [cle] })));
}

export function useTraiterAlerte() {
  const invalider = useInvalider("alertes", "tableau-de-bord");
  return useMutation({
    mutationFn: (cle: string) => api<Alerte>("/alertes/traiter", { method: "POST", body: { cle } }),
    onSuccess: invalider,
  });
}

export function useDeclencherRappel() {
  const invalider = useInvalider("rappels", "tracabilite", "lots", "produits", "alertes", "tableau-de-bord");
  return useMutation({
    mutationFn: (donnees: { lot: string; motif: string }) => api<RappelLot>("/rappels", { method: "POST", body: donnees }),
    onSuccess: invalider,
  });
}

export function useNotifierClient() {
  const invalider = useInvalider("rappels", "tracabilite", "tableau-de-bord");
  return useMutation({
    mutationFn: ({ rappel, client }: { rappel: string; client: string }) =>
      api<RappelLot>(`/rappels/${rappel}/clients/${client}/notifier`, { method: "POST" }),
    onSuccess: invalider,
  });
}
