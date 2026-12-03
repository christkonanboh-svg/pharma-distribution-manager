import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";
import type {
  ChangementStatutLot,
  Client,
  ClientSaisie,
  InventaireResultat,
  InventaireSaisie,
  Filtres,
  Fournisseur,
  FournisseurSaisie,
  Lot,
  MouvementStock,
  Page,
  Produit,
  ProduitSaisie,
  ReceptionSaisie,
} from "./types";

/**
 * Fabrique les requêtes d'une ressource REST classique (liste filtrée, création,
 * modification partielle), sur le modèle des ViewSets de DRF.
 */
function ressource<T extends { id: string }, Saisie>(chemin: string) {
  const cle = [chemin] as const;

  const liste = (filtres: Filtres = {}) =>
    queryOptions({
      queryKey: [...cle, filtres],
      queryFn: ({ signal }) => api<Page<T>>(`/${chemin}`, { signal, query: filtres }),
      placeholderData: (precedent) => precedent,
    });

  function useCreer() {
    const queryClient = useQueryClient();
    return useMutation({
      mutationFn: (donnees: Saisie) => api<T>(`/${chemin}`, { method: "POST", body: donnees }),
      onSuccess: () => queryClient.invalidateQueries({ queryKey: cle }),
    });
  }

  function useModifier() {
    const queryClient = useQueryClient();
    return useMutation({
      mutationFn: ({ id, ...donnees }: Partial<Saisie> & { actif?: boolean; id: string }) =>
        api<T>(`/${chemin}/${id}`, { method: "PATCH", body: donnees }),
      onSuccess: () => queryClient.invalidateQueries({ queryKey: cle }),
    });
  }

  return { cle, liste, useCreer, useModifier };
}

export type Ressource<T extends { id: string }, Saisie> = ReturnType<typeof ressource<T, Saisie>>;

export const produits = ressource<Produit, ProduitSaisie>("produits");
export const fournisseurs = ressource<Fournisseur, FournisseurSaisie>("fournisseurs");
export const clients = ressource<Client, ClientSaisie>("clients");

export const categoriesQuery = queryOptions({
  queryKey: ["produits", "categories"],
  queryFn: ({ signal }) => api<string[]>("/produits/categories", { signal }),
});

/* ---------- Lots et réception ---------- */

export const lotsQuery = (filtres: Filtres = {}) =>
  queryOptions({
    queryKey: ["lots", filtres],
    queryFn: ({ signal }) => api<Page<Lot>>("/lots", { signal, query: filtres }),
    placeholderData: (precedent) => precedent,
  });

export const mouvementsLotQuery = (lotId: string) =>
  queryOptions({
    queryKey: ["lots", lotId, "mouvements"],
    queryFn: ({ signal }) => api<MouvementStock[]>(`/lots/${lotId}/mouvements`, { signal }),
  });

export function useReceptionner() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (donnees: ReceptionSaisie) => api<Lot>("/receptions", { method: "POST", body: donnees }),
    onSuccess: () => {
      // Un nouveau lot change les lots et le stock disponible des produits.
      void queryClient.invalidateQueries({ queryKey: ["lots"] });
      void queryClient.invalidateQueries({ queryKey: ["produits"] });
      void queryClient.invalidateQueries({ queryKey: ["alertes"] });
      void queryClient.invalidateQueries({ queryKey: ["tableau-de-bord"] });
    },
  });
}

/** Invalide tout ce qui dépend des quantités ou des statuts de lots. */
function rafraichirStock(queryClient: ReturnType<typeof useQueryClient>) {
  for (const cle of ["lots", "produits", "alertes", "tableau-de-bord", "mouvements"]) {
    void queryClient.invalidateQueries({ queryKey: [cle] });
  }
}

/** F-22 : enregistre un inventaire ; chaque écart devient un mouvement AJUSTEMENT (RG-06). */
export function useInventaire() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (donnees: InventaireSaisie) => api<InventaireResultat>("/inventaires", { method: "POST", body: donnees }),
    onSuccess: () => rafraichirStock(queryClient),
  });
}

/** F-21 : met un lot en quarantaine, le remet en vente ou le retire du stock. */
export function useChangerStatutLot() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...corps }: ChangementStatutLot & { id: string }) => api<Lot>(`/lots/${id}/statut`, { method: "POST", body: corps }),
    onSuccess: () => rafraichirStock(queryClient),
  });
}
