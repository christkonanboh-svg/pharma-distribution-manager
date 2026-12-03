import { readStorage, writeStorage } from "@/lib/storage";
import { comptesInitiaux, type CompteStocke } from "./donnees";
import {
  commandesDemo,
  livraisonsDemo,
  mouvementsDemo,
  prelevementsInitiaux,
  type CommandeStockee,
  type LivraisonStockee,
  type PrelevementStocke,
} from "./donneesCommandes";
import {
  clientsInitiaux,
  fournisseursInitiaux,
  lotsInitiaux,
  produitsInitiaux,
  type ClientStocke,
  type FournisseurStocke,
  type LotStocke,
  type MouvementStocke,
  type ProduitStocke,
} from "./donneesStock";

/**
 * Base du faux serveur. Elle est gardée dans localStorage pour que les données
 * créées et les sessions survivent à un rechargement, comme avec un vrai back.
 * Hors navigateur (tests), elle reste en mémoire. La clé change quand la forme
 * des données change, pour ne pas relire un ancien état incompatible.
 */
const CLE = "dpci-mock-v5";

/** Alerte marquée comme traitée, au niveau de gravité qu'elle avait alors. */
export interface AlerteTraitee {
  cle: string;
  niveau: "ATTENTION" | "CRITIQUE";
  par: string;
  date: string;
}

export interface RappelStocke {
  id: string;
  lot: string;
  motif: string;
  date_rappel: string;
  declenche_par: string;
  quantite_retiree: number;
  clients: {
    id: string;
    client: string;
    commande: string;
    quantite: number;
    date_sortie: string;
    statut: "A_CONTACTER" | "NOTIFIE";
    date_notification: string | null;
  }[];
}

export interface Etat {
  comptes: CompteStocke[];
  /** jeton → id du compte */
  jetons: Record<string, string>;
  produits: ProduitStocke[];
  fournisseurs: FournisseurStocke[];
  clients: ClientStocke[];
  lots: LotStocke[];
  mouvements: MouvementStocke[];
  commandes: CommandeStockee[];
  prelevements: PrelevementStocke[];
  livraisons: LivraisonStockee[];
  alertesTraitees: AlerteTraitee[];
  rappels: RappelStocke[];
}

const tables = [
  "comptes",
  "produits",
  "fournisseurs",
  "clients",
  "lots",
  "mouvements",
  "commandes",
  "prelevements",
  "livraisons",
  "alertesTraitees",
  "rappels",
] as const;

let etat: Etat | null = null;

function initial(): Etat {
  return structuredClone({
    comptes: comptesInitiaux,
    jetons: {},
    produits: produitsInitiaux,
    fournisseurs: fournisseursInitiaux,
    clients: clientsInitiaux,
    lots: lotsInitiaux,
    mouvements: mouvementsDemo,
    commandes: commandesDemo,
    prelevements: prelevementsInitiaux,
    livraisons: livraisonsDemo,
    alertesTraitees: [],
    rappels: [],
  });
}

function charger(): Etat {
  if (etat) return etat;
  const brut = readStorage(CLE);
  if (brut) {
    try {
      const lu = JSON.parse(brut) as Etat;
      if (tables.every((t) => Array.isArray(lu[t])) && lu.jetons && typeof lu.jetons === "object") {
        etat = lu;
        return etat;
      }
    } catch {
      /* contenu illisible : on repart du jeu de démonstration */
    }
  }
  etat = initial();
  return etat;
}

function sauver() {
  if (etat) writeStorage(CLE, JSON.stringify(etat));
}

export const base = {
  /** Accès direct aux tables ; appeler `sauver()` après une écriture. */
  donnees(): Etat {
    return charger();
  },
  sauver,
  comptes(): CompteStocke[] {
    return charger().comptes;
  },
  parId(id: string) {
    return charger().comptes.find((c) => c.id === id);
  },
  parIdentifiant(identifiant: string) {
    const cherche = identifiant.trim().toLowerCase();
    return charger().comptes.find((c) => c.identifiant === cherche);
  },
  ajouter(compte: CompteStocke) {
    charger().comptes.push(compte);
    sauver();
  },
  modifier(id: string, changements: Partial<CompteStocke>) {
    const compte = this.parId(id);
    if (!compte) return undefined;
    Object.assign(compte, changements);
    sauver();
    return compte;
  },
  ouvrirSession(id: string): string {
    const jeton = crypto.randomUUID().replaceAll("-", "");
    charger().jetons[jeton] = id;
    sauver();
    return jeton;
  },
  compteDuJeton(jeton: string) {
    const id = charger().jetons[jeton];
    return id ? this.parId(id) : undefined;
  },
  fermerSession(jeton: string) {
    delete charger().jetons[jeton];
    sauver();
  },
  /** Revient au jeu de démonstration (tests, ou bouton de réinitialisation). */
  reinitialiser() {
    etat = initial();
    sauver();
  },
};
