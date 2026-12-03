import type { ErreurApi } from "./types";

const CLE_JETON = "dpci-jeton";

/**
 * Le jeton vit dans sessionStorage : il disparaît à la fermeture de l'onglet,
 * et il n'est jamais lu par autre chose que ce module.
 */
export const jeton = {
  lire(): string | null {
    try {
      return window.sessionStorage.getItem(CLE_JETON);
    } catch {
      return null;
    }
  },
  ecrire(valeur: string) {
    try {
      window.sessionStorage.setItem(CLE_JETON, valeur);
    } catch {
      /* session limitée à la page, sans conséquence */
    }
  },
  effacer() {
    try {
      window.sessionStorage.removeItem(CLE_JETON);
    } catch {
      /* rien à effacer */
    }
  },
};

/** Émis quand le serveur refuse le jeton : l'application renvoie vers la connexion. */
export const EVENEMENT_SESSION_EXPIREE = "dpci:session-expiree";

export class ApiErreur extends Error {
  readonly status: number;
  /** Messages par champ, quand le serveur valide un formulaire. */
  readonly champs: Record<string, string>;

  constructor(status: number, corps: ErreurApi | null) {
    const detail = corps && "detail" in corps && typeof corps.detail === "string" ? corps.detail : null;
    super(detail ?? messageParDefaut(status));
    this.name = "ApiErreur";
    this.status = status;
    this.champs = {};
    if (corps && !detail) {
      for (const [champ, messages] of Object.entries(corps)) {
        if (Array.isArray(messages) && typeof messages[0] === "string") this.champs[champ] = messages[0];
      }
    }
  }
}

function messageParDefaut(status: number): string {
  if (status === 0) return "Le serveur ne répond pas. Vérifiez la connexion puis réessayez.";
  if (status === 400) return "Certaines informations sont invalides.";
  if (status === 401) return "Votre session a expiré. Reconnectez-vous.";
  if (status === 403) return "Votre rôle ne permet pas cette action.";
  if (status === 404) return "Élément introuvable.";
  return "Une erreur inattendue est survenue. Réessayez dans un instant.";
}

interface Options {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, string | undefined>;
  signal?: AbortSignal;
}

export async function api<T>(chemin: string, { method = "GET", body, query, signal }: Options = {}): Promise<T> {
  const url = new URL(`/api${chemin}`, window.location.origin);
  for (const [cle, valeur] of Object.entries(query ?? {})) {
    if (valeur) url.searchParams.set(cle, valeur);
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const valeurJeton = jeton.lire();
  if (valeurJeton) headers.Authorization = `Token ${valeurJeton}`;

  let reponse: Response;
  try {
    reponse = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ApiErreur(0, null);
  }

  if (reponse.status === 204) return undefined as T;
  const corps: unknown = await reponse.json().catch(() => null);

  if (!reponse.ok) {
    if (reponse.status === 401 && valeurJeton) {
      jeton.effacer();
      window.dispatchEvent(new Event(EVENEMENT_SESSION_EXPIREE));
    }
    throw new ApiErreur(reponse.status, corps as ErreurApi | null);
  }
  return corps as T;
}
