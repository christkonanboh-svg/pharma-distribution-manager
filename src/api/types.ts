/**
 * Contrat d'API, déduit du diagramme de classes (diagrammes-uml/02_classes.png).
 *
 * Les noms de champs suivent ce que renvoie Django REST Framework : snake_case,
 * identifiants UUID en chaîne, dates en ISO 8601. Les montants sont des entiers
 * en FCFA (pas de centimes). Le faux serveur (src/mocks) respecte ces formes.
 */
import type { Role } from "@/domain/roles";
import type { StatutCommande, StatutLot } from "@/domain/statuts";
import type { TypeAlerte } from "@/domain/alertes";
import type { StatutLivraison } from "@/domain/commandes";
import type { CodePeremption, EtatStock, TypeMouvement } from "@/domain/stock";

export type { Role, StatutCommande, StatutLivraison, StatutLot };

type Uuid = string;
/** Date seule, AAAA-MM-JJ. */
type DateIso = string;
/** Date et heure ISO 8601. */
type DateHeureIso = string;

/* ---------- Réponses génériques (format DRF) ---------- */

/** Pagination par défaut de DRF. */
export interface Page<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/**
 * Erreur DRF : `detail` pour une erreur globale, sinon une liste de messages
 * par champ (`{ "email": ["Adresse déjà utilisée."] }`).
 */
export type ErreurApi = { detail: string } | Record<string, string[]>;

/* ---------- Utilisateurs et session (F-01 à F-03) ---------- */

export type StatutUtilisateur = "ACTIF" | "INACTIF";

export interface Utilisateur {
  id: Uuid;
  identifiant: string;
  nom: string;
  email: string;
  role: Role;
  /** Intitulé du poste affiché (« Préparatrice »…). Complète `role`, absent de l'UML. */
  fonction: string;
  statut: StatutUtilisateur;
  date_creation: DateHeureIso;
  derniere_connexion: DateHeureIso | null;
}

export interface UtilisateurCreation {
  identifiant: string;
  nom: string;
  email: string;
  role: Role;
  fonction: string;
  mot_de_passe: string;
}

export type UtilisateurModification = Partial<Pick<Utilisateur, "nom" | "email" | "role" | "fonction" | "statut">>;

export interface FiltresUtilisateurs {
  search?: string;
  role?: Role;
  statut?: StatutUtilisateur;
}

export interface Connexion {
  identifiant: string;
  mot_de_passe: string;
}

/** Réponse de `POST /api/auth/connexion` (jeton au format TokenAuthentication de DRF). */
export interface SessionOuverte {
  token: string;
  utilisateur: Utilisateur;
}

/* ---------- Référentiels (F-05 à F-08) ---------- */

export type TypeClient = "PHARMACIE" | "STRUCTURE_SANTE";

export interface Produit {
  id: Uuid;
  code: string;
  designation: string;
  forme: string;
  dosage: string;
  categorie: string;
  prix_unitaire: number;
  seuil_stock_minimal: number;
  actif: boolean;
  /** Calculé côté serveur (RG-05) : lots disponibles et non périmés seulement. */
  stock_disponible: number;
  etat_stock: EtatStock;
}

export type ProduitSaisie = Omit<Produit, "id" | "actif" | "stock_disponible" | "etat_stock">;

export interface Fournisseur {
  id: Uuid;
  code: string;
  nom: string;
  contact: string;
  adresse: string;
  telephone: string;
  email: string;
  actif: boolean;
}

export type FournisseurSaisie = Omit<Fournisseur, "id" | "code" | "actif">;

export interface Client {
  id: Uuid;
  code: string;
  nom: string;
  type: TypeClient;
  adresse: string;
  contact: string;
  telephone: string;
  email: string;
  actif: boolean;
}

export type ClientSaisie = Omit<Client, "id" | "code" | "actif">;

/** Filtres communs des listes : recherche libre et filtres propres à chaque ressource. */
export type Filtres = Record<string, string | undefined>;

/* ---------- Stock et lots (F-15 à F-18) ---------- */

export interface Lot {
  id: Uuid;
  numero_lot: string;
  produit: Uuid;
  fournisseur: Uuid;
  /** Champs de lecture ajoutés par le serializer, pour l'affichage. */
  produit_code: string;
  produit_designation: string;
  fournisseur_nom: string;
  date_fabrication: DateIso | null;
  date_peremption: DateIso;
  quantite_recue: number;
  /** Calculé côté serveur à partir des mouvements. */
  quantite_disponible: number;
  /** Statut effectif : un lot dont la date est dépassée est renvoyé PERIME (RG-02). */
  statut: StatutLot;
  emplacement: string;
  date_reception: DateHeureIso;
}

/** Corps de `POST /api/inventaires` (F-22) : les quantités comptées, lot par lot. */
export interface InventaireSaisie {
  lignes: { lot: Uuid; quantite_comptee: number; motif: string }[];
}

/** Réponse de l'inventaire : un mouvement AJUSTEMENT par écart (RG-06). */
export interface InventaireResultat {
  reference: string;
  lots_comptes: number;
  ajustements: number;
}

/** Corps de `POST /api/lots/:id/statut` (F-21) : quarantaine, remise en vente ou retrait, avec un motif. */
export interface ChangementStatutLot {
  statut: "QUARANTAINE" | "DISPONIBLE" | "RETIRE";
  motif: string;
}

/** Corps de `POST /api/receptions` (F-15). */
export interface ReceptionSaisie {
  produit: Uuid;
  fournisseur: Uuid;
  numero_lot: string;
  date_fabrication: DateIso | null;
  date_peremption: DateIso;
  quantite_recue: number;
  emplacement: string;
  /** Contrôle qualité à réception : lot mis en quarantaine plutôt que disponible. */
  quarantaine: boolean;
}

export type { TypeMouvement };

/** RG-06 : un mouvement n'est jamais supprimé ni modifié. */
export interface MouvementStock {
  id: Uuid;
  lot: Uuid;
  date_mouvement: DateHeureIso;
  type: TypeMouvement;
  quantite: number;
  motif: string;
  reference: string;
  utilisateur: Uuid;
  utilisateur_nom: string;
}

/* ---------- Commandes (F-09 à F-13) ---------- */

export interface LigneCommande {
  id: Uuid;
  produit: Uuid;
  produit_code: string;
  produit_designation: string;
  quantite_demandee: number;
  /** Fixée à la validation : ce que le stock disponible pouvait couvrir (RG-05). */
  quantite_reservee: number;
  /** Fixée à la fin de la préparation ; l'écart avec la demande est le reliquat (F-13). */
  quantite_servie: number;
  /** Prix du catalogue au moment de la commande. */
  prix_unitaire: number;
}

export interface Commande {
  id: Uuid;
  numero: string;
  client: Uuid;
  client_nom: string;
  date_commande: DateHeureIso;
  statut: StatutCommande;
  montant_total: number;
  remarques: string;
  lignes: LigneCommande[];
  cree_par: Uuid;
  cree_par_nom: string;
  date_validation: DateHeureIso | null;
  /** Magasinier ou pharmacien qui a préparé la commande. */
  preparateur_nom: string | null;
}

export interface CommandeSaisie {
  client: Uuid;
  remarques: string;
  lignes: { produit: Uuid; quantite_demandee: number }[];
}

/** Réponse de `POST /api/commandes/disponibilite` : une entrée par ligne saisie. */
export interface Disponibilite {
  produit: Uuid;
  demande: number;
  disponible: number;
}

/** Ligne du bon de préparation : proposée en FEFO, puis enregistrée à la confirmation. */
export interface Prelevement {
  ligne: Uuid;
  produit_designation: string;
  lot: Uuid;
  numero_lot: string;
  date_peremption: DateIso;
  emplacement: string;
  quantite: number;
}

export interface BonPreparation {
  commande: Uuid;
  /** Vrai une fois la préparation confirmée : les prélèvements sont alors définitifs. */
  confirme: boolean;
  prelevements: Prelevement[];
  /** Quantités non servies, par ligne de commande. */
  reliquats: { ligne: Uuid; produit_designation: string; quantite: number }[];
}

/* ---------- Alertes (F-19, F-20, RG-03, RG-04) ---------- */

export type { TypeAlerte };
export type StatutAlerte = "ACTIVE" | "TRAITEE";

/**
 * Alerte calculée à la lecture. `cle` est stable (type + lot ou produit) et
 * `niveau` dit la gravité : une alerte traitée redevient active si elle s'aggrave.
 */
export interface Alerte {
  cle: string;
  type: TypeAlerte;
  niveau: "ATTENTION" | "CRITIQUE";
  statut: StatutAlerte;
  titre: string;
  detail: string;
  produit: Uuid;
  lot: Uuid | null;
  numero_lot: string | null;
  date_alerte: DateIso;
  traitee_par_nom: string | null;
  date_traitement: DateHeureIso | null;
}

/* ---------- Traçabilité et rappels (F-23 à F-27, RG-08) ---------- */

export type StatutRappel = "EN_COURS" | "CLOTURE";
export type StatutNotification = "A_CONTACTER" | "NOTIFIE";

/** Client qui a reçu (ou va recevoir) des unités d'un lot. */
export interface ClientLivre {
  client: Uuid;
  client_nom: string;
  telephone: string;
  commande: Uuid;
  commande_numero: string;
  commande_statut: StatutCommande;
  quantite: number;
  date_sortie: DateHeureIso;
}

export interface RappelClient extends ClientLivre {
  id: Uuid;
  statut: StatutNotification;
  date_notification: DateHeureIso | null;
}

export interface RappelLot {
  id: Uuid;
  lot: Uuid;
  numero_lot: string;
  produit_designation: string;
  motif: string;
  date_rappel: DateHeureIso;
  declenche_par_nom: string;
  statut: StatutRappel;
  /** Quantité encore en stock, sortie par le mouvement RETRAIT du rappel. */
  quantite_retiree: number;
  clients: RappelClient[];
}

export interface FicheTracabilite {
  lot: Lot;
  mouvements: MouvementStock[];
  clients: ClientLivre[];
  rappel: RappelLot | null;
}

/* ---------- Tableau de bord ---------- */

export interface TableauDeBord {
  indicateurs: {
    brouillons: number;
    a_preparer: number;
    pretes: number;
    en_livraison: number;
    alertes_actives: number;
    rappels_en_cours: number;
  };
  dernieres_commandes: Commande[];
  lots_a_surveiller: Lot[];
  mes_livraisons: Livraison[];
  /** Commandes reçues chaque jour sur les 14 derniers jours (le plus ancien d'abord). */
  activite: { jour: DateIso; commandes: number; montant: number }[];
  /** Produits actifs par état de stock, et ceux sous le seuil ou en rupture. */
  stock: {
    en_stock: number;
    sous_seuil: number;
    rupture: number;
    critiques: Pick<Produit, "id" | "code" | "designation" | "dosage" | "stock_disponible" | "seuil_stock_minimal" | "etat_stock">[];
  };
  livrees_7j: number;
  /** Répartitions affichées en camemberts. */
  repartition: {
    /** Commandes (hors annulées) par statut. */
    commandes: { statut: StatutCommande; n: number }[];
    /** Lots en stock par état de péremption. */
    peremption: { code: CodePeremption; n: number }[];
  };
}

/* ---------- Espace client ---------- */

/** Produit vu par un client : prix et tendance de disponibilité, sans quantité ni lot. */
export interface ProduitCatalogue {
  id: Uuid;
  code: string;
  designation: string;
  forme: string;
  dosage: string;
  categorie: string;
  prix_unitaire: number;
  disponibilite: EtatStock;
}

/** Réponse de `GET /api/client/moi` : la fiche du client connecté et son interlocuteur. */
export interface EspaceClient {
  client: Client;
  interlocuteur: { nom: string; email: string } | null;
}

/** Corps de `POST /api/client/commandes` : le client est déduit du jeton, jamais envoyé. */
export type CommandeClientSaisie = Omit<CommandeSaisie, "client">;

export interface SuiviCommandeClient {
  commande: Commande;
  livraison: Livraison | null;
}

/* ---------- Livraisons (F-29 à F-31) ---------- */

export interface Livraison {
  id: Uuid;
  commande: Uuid;
  commande_numero: string;
  client_nom: string;
  adresse: string;
  statut: StatutLivraison;
  livreur: Uuid;
  livreur_nom: string;
  date_depart: DateHeureIso;
  date_livraison: DateHeureIso | null;
  remarques: string;
}
