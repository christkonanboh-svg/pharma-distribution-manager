import type { Utilisateur } from "@/api/types";

/** Compte tel que le faux serveur le stocke : le mot de passe ne sort jamais de src/mocks. */
export type CompteStocke = Utilisateur & {
  mot_de_passe: string;
  /** Comptes CLIENT : fiche client à laquelle le compte donne accès (et à elle seule). */
  client?: string;
};

/** Mot de passe de tous les comptes de démonstration (repris de core/data.py). */
export const MOT_DE_PASSE_DEMO = "demo1234";

function compte(
  id: string,
  identifiant: string,
  nom: string,
  role: Utilisateur["role"],
  fonction: string,
  email: string,
  date_creation: string,
  derniere_connexion: string | null,
  statut: Utilisateur["statut"] = "ACTIF",
): CompteStocke {
  return {
    id: `00000000-0000-4000-8000-${id.padStart(12, "0")}`,
    identifiant,
    nom,
    email,
    role,
    fonction,
    statut,
    date_creation,
    derniere_connexion,
    mot_de_passe: MOT_DE_PASSE_DEMO,
  };
}

/** Jeu de démonstration, d'après DEMO_ACCOUNTS et ADMIN_USERS de core/data.py. */
export const comptesInitiaux: CompteStocke[] = [
  compte("1", "admin", "Administrateur DPCI", "ADMINISTRATEUR", "Administrateur", "admin@dpci.ci", "2026-01-05T08:00:00Z", "2026-11-25T07:30:00Z"),
  compte("2", "a.konan", "Awa Konan", "RESPONSABLE_COMMERCIAL", "Responsable commerciale", "a.konan@dpci.ci", "2026-01-12T09:00:00Z", "2026-11-25T08:12:00Z"),
  compte("3", "p.koffi", "Dr Patrick Koffi", "PHARMACIEN", "Pharmacien responsable", "p.koffi@dpci.ci", "2026-01-12T09:10:00Z", "2026-11-25T07:45:00Z"),
  compte("4", "m.diabate", "Moussa Diabaté", "MAGASINIER", "Responsable magasin", "m.diabate@dpci.ci", "2026-02-02T08:30:00Z", "2026-11-25T06:58:00Z"),
  compte("5", "a.yao", "Awa Yao", "MAGASINIER", "Préparatrice", "a.yao@dpci.ci", "2026-03-16T08:00:00Z", "2026-11-24T17:20:00Z"),
  compte("6", "s.traore", "Serge Traoré", "LIVREUR", "Livreur", "s.traore@dpci.ci", "2026-03-16T08:15:00Z", "2026-11-24T16:05:00Z"),
  compte("7", "k.bamba", "Koffi Bamba", "LIVREUR", "Livreur", "k.bamba@dpci.ci", "2026-04-01T08:00:00Z", "2026-10-26T08:30:00Z", "INACTIF"),
  {
    ...compte("8", "pharmacie.plateau", "Pharmacie du Plateau", "CLIENT", "Pharmacie", "contact@pharmacie-plateau.ci", "2026-02-20T10:00:00Z", "2026-11-23T11:40:00Z"),
    client: "00000000-0000-4000-b000-000000000001",
  },
  {
    ...compte("9", "chu.treichville", "CHU de Treichville", "CLIENT", "Structure de santé", "pharmacie@chu-treichville.ci", "2026-02-21T10:00:00Z", null),
    client: "00000000-0000-4000-b000-000000000002",
  },
];
