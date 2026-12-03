import { useQuery } from "@tanstack/react-query";
import { Check, ClipboardCheck, Info, PackageOpen, Play, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { commandeQuery, commandesQuery, preparationQuery, useActionCommande } from "@/api/commandes";
import type { Commande, Prelevement } from "@/api/types";
import { useMoi } from "@/app/session";
import { PageHeader } from "@/components/layout/PageHeader";
import { Annonce, useAnnonce } from "@/components/liste/Annonce";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Sheet } from "@/components/ui/Dialog";
import { Spinner } from "@/components/ui/Spinner";
import { aLeDroit } from "@/domain/permissions";
import { cn } from "@/lib/cn";
import { formatNombre } from "@/lib/format";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { NumeroLot, Peremption } from "@/features/stock/StockPage";

type Message = (ok: boolean, texte: string) => void;

const relatif = new Intl.RelativeTimeFormat("fr-FR", { numeric: "auto" });

/** « il y a 3 heures », « hier » : l'attente d'une commande dans la file. */
function attente(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 60) return relatif.format(-Math.max(minutes, 1), "minute");
  const heures = Math.round(minutes / 60);
  if (heures < 24) return relatif.format(-heures, "hour");
  return relatif.format(-Math.round(heures / 24), "day");
}

/**
 * Préparation des commandes validées (F-28). À gauche, la file d'attente (premier validé, premier préparé) ;
 * à droite, le bon : un parcours de prélèvement trié par emplacement, lots en FEFO (RG-01).
 */
export function PreparationPage() {
  const [choisie, setChoisie] = useState<string | null>(null);
  const [volet, setVolet] = useState(false);
  const large = useMediaQuery("(min-width: 64rem)");
  const { annonce, confirmer, signaler, fermer } = useAnnonce();
  const file = useQuery(commandesQuery({ statut: "VALIDEE,EN_PREPARATION" }));
  const commandes = [...(file.data?.results ?? [])].reverse();
  const active = choisie ?? commandes[0]?.id ?? null;
  const message: Message = (ok, texte) => (ok ? confirmer(texte) : signaler(texte));
  const bon = active ? <BonPreparation key={active} id={active} onMessage={message} /> : null;

  return (
    <>
      <PageHeader
        title="Préparation"
        description="Préparez les commandes validées une par une, en commençant par la première de la file."
      />
      <Annonce annonce={annonce} onClose={fermer} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,23rem)_minmax(0,1fr)]">
        <section aria-label="File d’attente" className="grid gap-3">
          <header className="flex items-baseline justify-between px-1">
            <h2 className="text-lg font-bold text-fg">Commandes à préparer</h2>
            {file.data ? (
              <span className="text-[15px] text-fg-muted">
                <span className="font-bold text-fg tabular-nums">{formatNombre(commandes.length)}</span> à préparer
              </span>
            ) : null}
          </header>

          {file.isPending ? (
            <div className="flex items-center gap-2 py-10 text-sm text-fg-muted">
              <Spinner />
              Chargement…
            </div>
          ) : file.isError ? (
            <p className="text-sm text-fg-muted">{file.error.message}</p>
          ) : commandes.length === 0 ? (
            <Card>
              <EmptyState icon={ClipboardCheck} title="Rien à préparer">
                Les commandes validées arrivent ici.
              </EmptyState>
            </Card>
          ) : (
            <ol className="grid gap-2">
              {commandes.map((c, rang) => (
                <Ticket
                  key={c.id}
                  commande={c}
                  rang={rang + 1}
                  actif={c.id === active}
                  onChoisir={() => {
                    setChoisie(c.id);
                    setVolet(true);
                  }}
                />
              ))}
            </ol>
          )}
        </section>

        {large ? (
          bon ?? (
            <Card>
              <EmptyState icon={PackageOpen} title="Aucun bon ouvert">
                Choisissez une commande dans la file.
              </EmptyState>
            </Card>
          )
        ) : null}
      </div>

      {large ? null : (
        <Sheet open={volet && bon !== null} onClose={() => setVolet(false)} title="Bon de préparation" width="max-w-xl">
          {bon}
        </Sheet>
      )}
    </>
  );
}

/* ---------- Un ticket de la file ---------- */

function Ticket({ commande: c, rang, actif, onChoisir }: { commande: Commande; rang: number; actif: boolean; onChoisir: () => void }) {
  const unites = c.lignes.reduce((t, l) => t + l.quantite_demandee, 0);
  const enCours = c.statut === "EN_PREPARATION";
  return (
    <li>
      <button
        type="button"
        onClick={onChoisir}
        aria-current={actif || undefined}
        className={cn(
          "flex w-full items-stretch overflow-hidden rounded-xl border bg-surface text-left shadow-card transition-colors",
          actif ? "border-accent ring-1 ring-accent" : "border-line hover:border-line-strong",
        )}
      >
        <span
          className={cn(
            "grid w-14 shrink-0 content-center justify-items-center border-r border-dashed text-xl leading-tight font-bold tabular-nums",
            actif ? "border-accent/50 bg-accent-soft text-accent-ink" : "border-line bg-surface-2 text-fg-muted",
          )}
        >
          <span className="text-xs font-semibold">N°</span>
          {rang}
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5 px-3.5 py-3 text-[15px]">
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-sm whitespace-nowrap text-fg-subtle">{c.numero}</span>
            {enCours ? (
              <Badge tone="blue" dot>
                Commencée
              </Badge>
            ) : (
              <Badge tone="slate">Pas commencée</Badge>
            )}
          </span>
          <span className="truncate font-semibold text-fg">{c.client_nom}</span>
          <span className="text-sm text-fg-muted">
            {c.lignes.length} produit{c.lignes.length > 1 ? "s" : ""} · {formatNombre(unites)} unités
            {c.date_validation ? ` · validée ${attente(c.date_validation)}` : ""}
          </span>
        </span>
      </button>
    </li>
  );
}

/* ---------- Le bon de préparation ---------- */

const etapes = [
  { statut: "VALIDEE", label: "Validée" },
  { statut: "EN_PREPARATION", label: "En préparation" },
  { statut: "PRETE", label: "Prête" },
] as const;

function BonPreparation({ id, onMessage }: { id: string; onMessage: Message }) {
  const moi = useMoi();
  const peutPreparer = aLeDroit(moi.role, "preparation.realiser");
  const commande = useQuery(commandeQuery(id));
  const bon = useQuery(preparationQuery(id));
  const action = useActionCommande();
  const [coches, setCoches] = useState<Set<string>>(() => new Set());

  if (commande.isPending || bon.isPending) {
    return (
      <Card className="flex items-center justify-center gap-2 py-16 text-sm text-fg-muted">
        <Spinner />
        Calcul des prélèvements…
      </Card>
    );
  }
  if (commande.isError || bon.isError) {
    return <Card className="px-5 py-4 text-sm text-fg-muted">{(commande.error ?? bon.error)?.message}</Card>;
  }

  const c = commande.data;
  const b = bon.data;
  // Le parcours suit les allées : tri par emplacement, l'ordre FEFO reste celui d'un même emplacement.
  const parcours = [...b.prelevements].sort((x, y) => (x.emplacement || "~").localeCompare(y.emplacement || "~"));
  const enCours = c.statut === "EN_PREPARATION" && !b.confirme;
  const courant = b.confirme ? 2 : etapes.findIndex((e) => e.statut === c.statut);
  const faits = b.confirme ? parcours.length : coches.size;
  const unites = parcours.reduce((t, p) => t + p.quantite, 0);

  function basculer(cle: string) {
    setCoches((avant) => {
      const apres = new Set(avant);
      if (apres.has(cle)) apres.delete(cle);
      else apres.add(cle);
      return apres;
    });
  }

  function lancer(nom: "preparer" | "confirmer-preparation") {
    action.mutate(
      { id, action: nom },
      {
        onSuccess: (maj) =>
          onMessage(
            true,
            nom === "preparer"
              ? `Préparation de ${maj.numero} commencée.`
              : `Commande ${maj.numero} prête : ${b.prelevements.length} prélèvement(s) enregistrés en sortie de stock.`,
          ),
        onError: (e) => onMessage(false, e.message),
      },
    );
  }

  return (
    <Card className="overflow-hidden">
      <header className="flex flex-wrap items-end justify-between gap-4 bg-frame px-5 py-4 text-frame-fg">
        <div className="min-w-0">
          <p className="text-xs text-frame-muted">Bon de préparation</p>
          <p className="font-mono text-lg font-semibold">{c.numero}</p>
          <p className="truncate text-sm text-frame-muted">{c.client_nom}</p>
        </div>
        <ol className="flex items-center gap-1.5 text-xs" aria-label="Avancement">
          {etapes.map((e, i) => (
            <li key={e.statut} className="flex items-center gap-1.5" aria-current={i === courant ? "step" : undefined}>
              {i > 0 ? <span aria-hidden className={cn("h-px w-4", i <= courant ? "bg-frame-accent" : "bg-frame-line")} /> : null}
              <span
                className={cn(
                  "rounded-full px-2.5 py-1 font-semibold",
                  i < courant && "text-frame-accent",
                  i === courant && "bg-frame-accent text-frame",
                  i > courant && "text-frame-muted",
                )}
              >
                {i < courant ? <Check className="mr-1 inline size-3" strokeWidth={3} aria-hidden /> : null}
                {e.label}
              </span>
            </li>
          ))}
        </ol>
      </header>

      {parcours.length === 0 ? (
        <p className="px-5 py-5 text-[15px] text-fg-muted">
          {b.confirme ? "Préparation antérieure au jeu de démonstration : pas de détail de lots." : "Aucun lot vendable pour cette commande."}
        </p>
      ) : (
        <>
          <div className="flex items-center gap-4 border-b border-line px-5 py-3">
            {(enCours && peutPreparer) || b.confirme ? (
              <>
                <p className="shrink-0 text-[15px] text-fg-muted">
                  <span className="font-bold text-fg tabular-nums">
                    {faits}/{parcours.length}
                  </span>{" "}
                  prélevés · {formatNombre(unites)} unités
                </p>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                  <span
                    className="block h-full rounded-full bg-accent transition-[width]"
                    style={{ width: `${(faits / parcours.length) * 100}%` }}
                  />
                </span>
              </>
            ) : (
              <p className="text-[15px] text-fg-muted">
                <span className="font-bold text-fg tabular-nums">{parcours.length}</span> prélèvement
                {parcours.length > 1 ? "s" : ""} · {formatNombre(unites)} unités, dans l’ordre des allées
              </p>
            )}
          </div>

          <ol aria-label="Parcours de prélèvement" className="px-5 py-4">
            {parcours.map((p, n) => {
              const cle = `${p.ligne}-${p.lot}`;
              return (
                <Arret
                  key={cle}
                  prelevement={p}
                  dernier={n === parcours.length - 1}
                  coche={b.confirme || coches.has(cle)}
                  cochable={enCours && peutPreparer}
                  onBasculer={() => basculer(cle)}
                />
              );
            })}
          </ol>
        </>
      )}

      {b.reliquats.length > 0 ? (
        <div className="t-amber tone-soft mx-5 mb-4 flex gap-2.5 rounded-lg border px-3.5 py-3 text-[15px] text-tone-ink">
          <TriangleAlert className="mt-px size-4 shrink-0" strokeWidth={2} aria-hidden />
          <div>
            <p className="font-semibold">Reliquat : servi en partie</p>
            <ul className="mt-1 grid gap-0.5">
              {b.reliquats.map((r) => (
                <li key={r.ligne}>
                  {r.produit_designation} : {formatNombre(r.quantite)} non servi{r.quantite > 1 ? "s" : ""}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {b.confirme ? null : peutPreparer ? (
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-2 px-5 py-3">
          <p className="text-xs text-fg-muted">
            {c.statut === "VALIDEE"
              ? "Commencer verrouille la commande : elle ne pourra plus être annulée."
              : faits < parcours.length
                ? "Cochez « Pris » à chaque lot pris. Confirmer enregistre la sortie du stock."
                : "Tout est prélevé. Confirmer enregistre une sortie de stock par lot."}
          </p>
          {c.statut === "VALIDEE" ? (
            <Button variant="primary" icon={Play} loading={action.isPending} onClick={() => lancer("preparer")}>
              Commencer la préparation
            </Button>
          ) : (
            <Button variant="primary" icon={ClipboardCheck} loading={action.isPending} onClick={() => lancer("confirmer-preparation")}>
              Confirmer la préparation
            </Button>
          )}
        </footer>
      ) : (
        <footer className="flex items-start gap-2.5 border-t border-line px-5 py-3 text-[15px] text-fg-muted">
          <Info className="mt-px size-4 shrink-0" strokeWidth={1.75} aria-hidden />
          La préparation est faite par le magasin ou le pharmacien responsable.
        </footer>
      )}
    </Card>
  );
}

interface ArretProps {
  prelevement: Prelevement;
  dernier: boolean;
  coche: boolean;
  cochable: boolean;
  onBasculer: () => void;
}

/** Un arrêt du parcours : l'emplacement, le lot à prendre et la quantité. */
function Arret({ prelevement: p, dernier, coche, cochable, onBasculer }: ArretProps) {
  const [allee, casier] = (p.emplacement || "—").split("-");
  return (
    <li className="relative flex gap-4 pb-4 last:pb-0">
      {dernier ? null : <span aria-hidden className="absolute top-16 bottom-0 left-12 w-0.5 bg-line" />}
      <span
        className={cn(
          "relative z-10 grid w-24 shrink-0 gap-0.5 rounded-lg border px-2 py-2 text-center leading-tight",
          coche ? "border-accent bg-accent text-accent-fg" : "border-line-strong bg-surface-2 text-fg",
        )}
      >
        {p.emplacement ? (
          <>
            <span className="text-sm">
              Allée <span className="font-mono text-base font-bold">{allee}</span>
            </span>
            {casier ? (
              <span className="text-sm">
                Casier <span className="font-mono text-base font-bold">{casier}</span>
              </span>
            ) : null}
          </>
        ) : (
          <span className="text-sm">Sans emplacement</span>
        )}
      </span>

      <div className={cn("min-w-0 flex-1 pt-0.5", coche && "opacity-60")}>
        <p className={cn("text-base font-semibold text-fg", coche && "line-through decoration-fg-subtle")}>{p.produit_designation}</p>
        <p className="mt-0.5 text-sm text-fg-muted">
          Lot <NumeroLot>{p.numero_lot}</NumeroLot>
        </p>
        <div className="mt-1 text-sm text-fg-muted">
          <Peremption date={p.date_peremption} />
        </div>
      </div>

      <div className="flex shrink-0 items-start gap-3 pt-0.5">
        <p className="text-right">
          <span className="block text-xl leading-none font-bold text-fg tabular-nums">{formatNombre(p.quantite)}</span>
          <span className="text-sm text-fg-subtle">à prendre</span>
        </p>
        {cochable ? (
          <button
            type="button"
            role="checkbox"
            aria-checked={coche}
            aria-label={`${p.produit_designation}, lot ${p.numero_lot} : pris`}
            onClick={onBasculer}
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-lg border-2 px-3 font-semibold transition-colors",
              coche ? "border-accent bg-accent text-accent-fg" : "border-line-strong bg-surface text-fg hover:border-accent",
            )}
          >
            <span
              aria-hidden
              className={cn("grid size-5 place-items-center rounded border-2", coche ? "border-accent-fg" : "border-line-strong")}
            >
              {coche ? <Check className="size-3.5" strokeWidth={3} /> : null}
            </span>
            Pris
          </button>
        ) : null}
      </div>
    </li>
  );
}
