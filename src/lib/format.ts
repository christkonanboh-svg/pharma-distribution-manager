const nombre = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const dateCourte = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const dateHeure = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** 12500 → « 12 500 FCFA » (espace fine insécable entre les milliers). */
export function formatFcfa(montant: number): string {
  return `${nombre.format(montant)}\u00a0FCFA`;
}

export function formatNombre(valeur: number): string {
  return nombre.format(valeur);
}

/** pluriel(3, "client prévenu", "clients prévenus") → « 3 clients prévenus ». */
export function pluriel(n: number, un: string, plusieurs: string): string {
  return `${nombre.format(n)} ${n > 1 ? plusieurs : un}`;
}

/** « Awa Konan » → « AK » ; « m.diabate » → « MD ». */
export function initiales(nom: string): string {
  const parts = nom
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2);
  return parts.map((p) => p.charAt(0).toUpperCase()).join("");
}

/** Pour comparer sans tenir compte des accents ni de la casse : « Diabaté » → « diabate ». */
export function sansAccents(texte: string): string {
  return texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Date ISO et heure → « 25 nov. 2026, 08:12 » (heure locale). */
export function formatDateHeure(iso: string): string {
  return dateHeure.format(new Date(iso));
}

/** Date ISO (AAAA-MM-JJ) → « 25 nov. 2026 ». */
export function formatDate(iso: string): string {
  return dateCourte.format(new Date(`${iso}T00:00:00`));
}

/** Nombre de jours entiers entre aujourd'hui et une date ISO (négatif si dépassée). */
export function joursRestants(iso: string, aujourdHui: Date = new Date()): number {
  const cible = new Date(`${iso}T00:00:00`);
  const jour = new Date(aujourdHui.getFullYear(), aujourdHui.getMonth(), aujourdHui.getDate());
  return Math.round((cible.getTime() - jour.getTime()) / 86_400_000);
}
