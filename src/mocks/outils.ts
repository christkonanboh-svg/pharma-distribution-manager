import { HttpResponse } from "msw";
import type { Page } from "@/api/types";
import { aLeDroit, type Action } from "@/domain/permissions";
import { sansAccents } from "@/lib/format";
import { base } from "./base";
import type { CompteStocke } from "./donnees";

/** Horloge du faux serveur : les tests la figent pour que la péremption ne dépende pas du jour. */
export const horloge = { maintenant: () => new Date() };

export const erreur = (status: number, detail: string) => HttpResponse.json({ detail }, { status });

export const erreursChamps = (champs: Record<string, string>) =>
  HttpResponse.json(
    Object.fromEntries(Object.entries(champs).map(([champ, message]) => [champ, [message]])),
    { status: 400 },
  );

export function jetonDe(request: Request): string | null {
  const entete = request.headers.get("Authorization");
  return entete?.startsWith("Token ") ? entete.slice(6) : null;
}

/** Compte authentifié et actif, ou réponse d'erreur à renvoyer telle quelle. */
export function authentifier(request: Request): CompteStocke | Response {
  const jeton = jetonDe(request);
  const compte = jeton ? base.compteDuJeton(jeton) : undefined;
  if (!compte || compte.statut !== "ACTIF") return erreur(401, "Votre session a expiré. Reconnectez-vous.");
  return compte;
}

/** Personnel connecté (les comptes clients n'ont pas accès à l'application de gestion). */
export function authentifierPersonnel(request: Request): CompteStocke | Response {
  const moi = authentifier(request);
  if (moi instanceof Response) return moi;
  if (moi.role === "CLIENT") return erreur(403, "Réservé au personnel de la DPCI.");
  return moi;
}

/** Personnel autorisé pour une action sensible (RG-10). */
export function autoriser(request: Request, action: Action): CompteStocke | Response {
  const moi = authentifierPersonnel(request);
  if (moi instanceof Response) return moi;
  if (!aLeDroit(moi.role, action)) return erreur(403, "Votre rôle ne permet pas cette action.");
  return moi;
}

export function correspond(recherche: string, ...champs: string[]): boolean {
  const cherche = sansAccents(recherche.trim());
  return !cherche || champs.some((c) => sansAccents(c).includes(cherche));
}

export function page<T>(results: T[]): Page<T> {
  return { count: results.length, next: null, previous: null, results };
}

export async function corpsJson<T>(request: Request): Promise<Partial<T>> {
  const corps: unknown = await request.json().catch(() => null);
  return corps && typeof corps === "object" ? (corps as Partial<T>) : {};
}
