import { Link, useNavigate, type LinkProps } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import type { Tone } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";
import { formatNombre } from "@/lib/format";

export interface Part {
  cle: string;
  libelle: string;
  valeur: number;
  tone: Tone;
  /** Écran ouvert au clic sur la part ou sur sa ligne de légende. */
  vers?: LinkProps["to"];
}

interface CamembertProps {
  parts: Part[];
  /** Mot placé sous le total au centre : « commandes », « produits »… */
  unite: string;
  /** Description lue par les lecteurs d'écran. */
  titre: string;
  className?: string;
}

const R = 42;
const CENTRE = 60;
const LARGEUR = 18;
const CIRCONFERENCE = 2 * Math.PI * R;
const ESPACE = 1.2; // petit blanc entre les parts, en unités de circonférence

/**
 * Anneau (camembert évidé) interactif : survol ou focus d'une part → elle s'épaissit et le centre
 * affiche son détail ; clic sur une part ou sa ligne de légende → ouvre l'écran lié. Utilisable au clavier.
 * Les parts à zéro restent dans la légende, mais n'ont pas d'arc.
 */
export function Camembert({ parts, unite, titre, className }: CamembertProps) {
  const navigate = useNavigate();
  const [actif, setActif] = useState<string | null>(null);
  const total = parts.reduce((t, p) => t + p.valeur, 0);

  const arcs = useMemo(() => {
    let cumul = 0;
    return parts.map((p) => {
      const part = total > 0 ? p.valeur / total : 0;
      const longueur = part * CIRCONFERENCE;
      const arc = { ...p, part, longueur, debut: cumul };
      cumul += longueur;
      return arc;
    });
  }, [parts, total]);

  const courante = arcs.find((a) => a.cle === actif) ?? null;
  const pct = (p: number) => `${Math.round(p * 100)} %`;

  return (
    <div className={cn("grid min-w-0 items-center gap-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-6", className)}>
      <div className="relative mx-auto size-56 max-w-full shrink-0">
        <svg viewBox="0 0 120 120" role="img" aria-label={titre} className="size-full -rotate-90">
          <circle cx={CENTRE} cy={CENTRE} r={R} fill="none" strokeWidth={LARGEUR} className="stroke-surface-2" />
          {total > 0
            ? arcs
                .filter((a) => a.valeur > 0)
                .map((a) => {
                  const estActif = a.cle === actif;
                  const visible = Math.max(0, a.longueur - (arcs.filter((x) => x.valeur > 0).length > 1 ? ESPACE : 0));
                  return (
                    <circle
                      key={a.cle}
                      cx={CENTRE}
                      cy={CENTRE}
                      r={R}
                      fill="none"
                      className={cn(`t-${a.tone}`, "cursor-pointer outline-none transition-[stroke-width,opacity] duration-200")}
                      stroke="var(--t)"
                      strokeWidth={estActif ? LARGEUR + 5 : LARGEUR}
                      strokeDasharray={`${visible} ${CIRCONFERENCE - visible}`}
                      strokeDashoffset={-a.debut}
                      opacity={actif && !estActif ? 0.35 : 1}
                      tabIndex={0}
                      role="img"
                      aria-label={`${a.libelle} : ${formatNombre(a.valeur)} ${unite}, ${pct(a.part)}`}
                      onMouseEnter={() => setActif(a.cle)}
                      onMouseLeave={() => setActif(null)}
                      onFocus={() => setActif(a.cle)}
                      onBlur={() => setActif(null)}
                      onClick={() => (a.vers ? void navigate({ to: a.vers }) : undefined)}
                      onKeyDown={(e) => {
                        if (a.vers && (e.key === "Enter" || e.key === " ")) {
                          e.preventDefault();
                          void navigate({ to: a.vers });
                        }
                      }}
                    />
                  );
                })
            : null}
        </svg>
        {/* Le texte reste dans le trou de l'anneau : cadre de la taille du trou, retour à la ligne si besoin. */}
        <div
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-1/2 flex w-[48%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center text-center"
        >
          <span className="max-w-full text-3xl leading-none font-bold text-fg tabular-nums">{formatNombre(courante ? courante.valeur : total)}</span>
          <span className="mt-1 max-w-full text-sm leading-tight [overflow-wrap:anywhere] text-fg-muted">
            {courante ? courante.libelle : total > 1 ? unite : unite.replace(/s$/, "")}
          </span>
          {courante ? <span className="text-sm leading-tight font-semibold text-fg tabular-nums">{pct(courante.part)}</span> : null}
        </div>
      </div>

      <ul className="grid min-w-0 gap-1" aria-label={`Légende : ${titre}`}>
        {arcs.map((a) => {
          const contenu = (
            <>
              <span aria-hidden className={cn(`t-${a.tone}`, "size-3 shrink-0 rounded-sm bg-tone")} />
              <span className="min-w-0 flex-1 text-fg [overflow-wrap:anywhere]">{a.libelle}</span>
              <span className="shrink-0 font-bold text-fg tabular-nums">{formatNombre(a.valeur)}</span>
              <span className="w-11 shrink-0 text-right text-sm text-fg-muted tabular-nums">{pct(a.part)}</span>
            </>
          );
          const classes = cn(
            "flex min-w-0 items-center gap-2.5 rounded-lg px-2.5 py-2 transition-colors",
            a.cle === actif ? "bg-surface-2" : "hover:bg-surface-2",
            a.valeur === 0 && "opacity-60",
          );
          const evenements = {
            onMouseEnter: () => setActif(a.cle),
            onMouseLeave: () => setActif(null),
            onFocus: () => setActif(a.cle),
            onBlur: () => setActif(null),
          };
          return (
            <li key={a.cle}>
              {a.vers ? (
                <Link to={a.vers} className={classes} {...evenements}>
                  {contenu}
                </Link>
              ) : (
                <div className={classes} {...evenements}>
                  {contenu}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
