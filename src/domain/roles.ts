import type { Tone } from "@/components/ui/Badge";

/** Énumération `Role` du diagramme de classes (diagrammes-uml/02_classes.png). */
export const roles = [
  "ADMINISTRATEUR",
  "RESPONSABLE_COMMERCIAL",
  "MAGASINIER",
  "LIVREUR",
  "PHARMACIEN",
  "CLIENT",
] as const;

export type Role = (typeof roles)[number];

/** Rôles du personnel : ceux qui entrent dans l'application de gestion. */
export const rolesInternes = roles.filter((r): r is Exclude<Role, "CLIENT"> => r !== "CLIENT");

export const role: Record<Role, { label: string; tone: Tone; detail: string }> = {
  ADMINISTRATEUR: { label: "Administrateur", tone: "slate", detail: "Comptes, rôles et paramètres" },
  RESPONSABLE_COMMERCIAL: { label: "Responsable commercial", tone: "teal", detail: "Commandes, clients, rapports" },
  MAGASINIER: { label: "Magasinier", tone: "blue", detail: "Réception, lots, préparation" },
  LIVREUR: { label: "Livreur", tone: "amber", detail: "Tournées et confirmations de livraison" },
  PHARMACIEN: { label: "Pharmacien responsable", tone: "violet", detail: "Traçabilité, rappels, produits sensibles" },
  CLIENT: { label: "Client", tone: "indigo", detail: "Pharmacie ou structure de santé" },
};

export function estRole(valeur: unknown): valeur is Role {
  return typeof valeur === "string" && (roles as readonly string[]).includes(valeur);
}
