import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { ProduitCatalogue } from "@/api/types";
import { readStorage, writeStorage } from "@/lib/storage";

/**
 * Panier du client, conservé dans le navigateur (une clé par compte). Les prix
 * affichés sont indicatifs : le serveur reprend le prix du catalogue à l'envoi.
 */

export interface LignePanier {
  produit: ProduitCatalogue;
  quantite: number;
}

interface Panier {
  lignes: LignePanier[];
  nombre: number;
  total: number;
  ajouter: (produit: ProduitCatalogue, quantite?: number) => void;
  changer: (produitId: string, quantite: number) => void;
  retirer: (produitId: string) => void;
  vider: () => void;
  ouvert: boolean;
  ouvrir: () => void;
  fermer: () => void;
}

const Contexte = createContext<Panier | null>(null);

export const QUANTITE_MAX = 9999;
const borner = (q: number) => Math.min(QUANTITE_MAX, Math.max(1, Math.round(q) || 1));

function lire(cle: string): LignePanier[] {
  try {
    const lu: unknown = JSON.parse(readStorage(cle) ?? "[]");
    return Array.isArray(lu) ? (lu as LignePanier[]).filter((l) => l?.produit?.id && l.quantite > 0) : [];
  } catch {
    return [];
  }
}

export function PanierProvider({ compte, children }: { compte: string; children: ReactNode }) {
  const cle = `dpci-panier-${compte}`;
  const [lignes, setLignes] = useState<LignePanier[]>(() => lire(cle));
  const [ouvert, setOuvert] = useState(false);

  useEffect(() => writeStorage(cle, JSON.stringify(lignes)), [cle, lignes]);

  const valeur = useMemo<Panier>(
    () => ({
      lignes,
      nombre: lignes.length,
      total: lignes.reduce((t, l) => t + l.quantite * l.produit.prix_unitaire, 0),
      ajouter: (produit, quantite = 1) =>
        setLignes((ls) =>
          ls.some((l) => l.produit.id === produit.id)
            ? ls.map((l) => (l.produit.id === produit.id ? { produit, quantite: borner(l.quantite + quantite) } : l))
            : [...ls, { produit, quantite: borner(quantite) }],
        ),
      changer: (id, quantite) => setLignes((ls) => ls.map((l) => (l.produit.id === id ? { ...l, quantite: borner(quantite) } : l))),
      retirer: (id) => setLignes((ls) => ls.filter((l) => l.produit.id !== id)),
      vider: () => setLignes([]),
      ouvert,
      ouvrir: () => setOuvert(true),
      fermer: () => setOuvert(false),
    }),
    [lignes, ouvert],
  );

  return <Contexte value={valeur}>{children}</Contexte>;
}

export function usePanier(): Panier {
  const panier = useContext(Contexte);
  if (!panier) throw new Error("usePanier doit être utilisé dans PanierProvider.");
  return panier;
}
