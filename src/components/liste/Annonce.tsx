import { Check, CircleAlert, X } from "lucide-react";
import { useEffect, useState } from "react";
import { IconButton } from "@/components/ui/IconButton";

export interface AnnonceTexte {
  ton: "ok" | "erreur";
  texte: string;
}

/** Message de retour d'une action ; une confirmation s'efface d'elle-même. */
export function useAnnonce() {
  const [annonce, setAnnonce] = useState<AnnonceTexte | null>(null);
  useEffect(() => {
    if (annonce?.ton !== "ok") return;
    const t = window.setTimeout(() => setAnnonce(null), 5000);
    return () => window.clearTimeout(t);
  }, [annonce]);
  return {
    annonce,
    confirmer: (texte: string) => setAnnonce({ ton: "ok", texte }),
    signaler: (texte: string) => setAnnonce({ ton: "erreur", texte }),
    fermer: () => setAnnonce(null),
  };
}

export function Annonce({ annonce, onClose }: { annonce: AnnonceTexte | null; onClose: () => void }) {
  return (
    <div aria-live="polite" className="empty:hidden">
      {annonce ? (
        <div
          role={annonce.ton === "erreur" ? "alert" : undefined}
          className={`${annonce.ton === "ok" ? "t-green" : "t-rose"} tone-soft mb-4 flex items-center gap-2.5 rounded-md border py-1.5 pr-1.5 pl-3 text-[15px] text-tone-ink`}
        >
          {annonce.ton === "ok" ? (
            <Check className="size-4 shrink-0 text-tone" strokeWidth={2} aria-hidden />
          ) : (
            <CircleAlert className="size-4 shrink-0 text-tone" strokeWidth={1.75} aria-hidden />
          )}
          <span className="flex-1">{annonce.texte}</span>
          <IconButton icon={X} label="Fermer le message" onClick={onClose} className="size-7" />
        </div>
      ) : null}
    </div>
  );
}

/** Erreur globale en tête d'un formulaire. */
export function ErreurFormulaire({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="t-rose tone-soft flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-[15px] text-tone-ink"
    >
      <CircleAlert className="mt-px size-4 shrink-0 text-tone" strokeWidth={1.75} aria-hidden />
      {message}
    </div>
  );
}
