import { useQuery } from "@tanstack/react-query";
import { Boxes, Search } from "lucide-react";
import { useState } from "react";
import { lotsQuery, mouvementsLotQuery } from "@/api/ressources";
import type { Lot, MouvementStock } from "@/api/types";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, type Tone } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { TextField } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/Table";
import { statutLot } from "@/domain/statuts";
import { codePeremption, effetMouvement, peremptionInfo, typeMouvementInfo } from "@/domain/stock";
import { cn } from "@/lib/cn";
import { formatDate, formatDateHeure, formatNombre, joursRestants, pluriel } from "@/lib/format";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { useValeurPosee } from "@/lib/useValeurPosee";

/** Délai lisible avant ou depuis la péremption. */
function delai(date: string): string {
  const jours = joursRestants(date);
  return jours < 0 ? `dépassée de ${formatNombre(-jours)} j` : jours === 0 ? "aujourd’hui" : `dans ${formatNombre(jours)} j`;
}

/** Le délai en une phrase : « Périmé depuis 6 jours », « Périme dans 11 jours ». */
function phraseDelai(date: string): string {
  const jours = joursRestants(date);
  if (jours < 0) return `Périmé depuis ${pluriel(-jours, "jour", "jours")}`;
  return jours === 0 ? "Périme aujourd’hui" : `Périme dans ${pluriel(jours, "jour", "jours")}`;
}

/**
 * Date de péremption avec son état (RG-02, RG-03). Toujours la date en haut et l'étiquette dessous :
 * d'une ligne à l'autre, l'étiquette commence au même endroit quelle que soit la longueur de la date.
 */
export function Peremption({ date }: { date: string }) {
  const code = codePeremption(date);
  return (
    <div className="grid justify-items-start gap-1">
      <span className="whitespace-nowrap tabular-nums">{formatDate(date)}</span>
      {code === "CONFORME" ? null : (
        <Badge tone={peremptionInfo[code].tone} dot>
          {phraseDelai(date)}
        </Badge>
      )}
    </div>
  );
}

export function NumeroLot({ children }: { children: string }) {
  return <span className="font-mono text-[15px] whitespace-nowrap text-fg">{children}</span>;
}

/* ---------- Lecture d'un lot ---------- */

/** La teinte qui résume un lot : son statut s'il est bloqué, sinon l'état de sa péremption. */
function teinte(l: Lot): Tone {
  return l.statut === "DISPONIBLE" ? peremptionInfo[codePeremption(l.date_peremption)].tone : statutLot[l.statut].tone;
}

type Filtre = "tous" | "surveiller" | "PERIME" | "QUARANTAINE" | "RETIRE";

const filtres: { cle: Filtre; label: string; tone?: Tone; garde: (l: Lot) => boolean }[] = [
  { cle: "tous", label: "Tous les lots", garde: () => true },
  {
    cle: "surveiller",
    label: "À surveiller",
    tone: "amber",
    garde: (l) => l.statut === "DISPONIBLE" && codePeremption(l.date_peremption) === "A_SURVEILLER",
  },
  { cle: "PERIME", label: "Périmés", tone: "rose", garde: (l) => l.statut === "PERIME" },
  { cle: "QUARANTAINE", label: "Quarantaine", tone: "amber", garde: (l) => l.statut === "QUARANTAINE" },
  { cle: "RETIRE", label: "Retirés", tone: "slate", garde: (l) => l.statut === "RETIRE" },
];

/** Regroupe les lots par allée (lettre de l'emplacement), puis par casier. */
function plan(lots: Lot[]): [string, [string, Lot[]][]][] {
  const allees = new Map<string, Map<string, Lot[]>>();
  for (const l of lots) {
    const casier = l.emplacement || "—";
    const allee = l.emplacement ? (casier.split("-")[0] ?? casier) : "—";
    const casiers = allees.get(allee) ?? new Map<string, Lot[]>();
    casiers.set(casier, [...(casiers.get(casier) ?? []), l]);
    allees.set(allee, casiers);
  }
  return [...allees.entries()]
    .sort(([a], [b]) => (a === "—" ? 1 : b === "—" ? -1 : a.localeCompare(b)))
    .map(([allee, casiers]) => [allee, [...casiers.entries()].sort(([a], [b]) => a.localeCompare(b))]);
}

/* ---------- Page ---------- */

/**
 * Stock par lot (F-16 à F-18), présenté comme le plan du magasin : allées, casiers, et dans chaque casier
 * les lots avec leur niveau restant et leur péremption. La fiche du lot s'ouvre à droite.
 */
export function StockPage() {
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [lotId, setLotId] = useState<string | null>(null);
  const [vue, setVue] = useState<"liste" | "plan">("liste");
  const large = useMediaQuery("(min-width: 80rem)");
  const liste = useQuery(lotsQuery({ search: useValeurPosee(recherche) || undefined }));

  const tous = liste.data?.results ?? [];
  const garde = filtres.find((f) => f.cle === filtre)?.garde ?? (() => true);
  const visibles = tous.filter(garde);
  const lot = tous.find((l) => l.id === lotId) ?? null;
  const unites = visibles.reduce((t, l) => t + (l.statut === "DISPONIBLE" ? l.quantite_disponible : 0), 0);

  return (
    <>
      <PageHeader title="Stock et lots" description="Tous les lots en stock, avec leur quantité restante et leur date de péremption. Cliquez sur « Voir la fiche » pour le détail d’un lot." />

      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div role="group" aria-label="Filtrer les lots" className="flex flex-wrap gap-1.5">
          {filtres.map((f) => {
            const n = tous.filter(f.garde).length;
            const actif = f.cle === filtre;
            return (
              <button
                key={f.cle}
                type="button"
                aria-pressed={actif}
                onClick={() => setFiltre(f.cle)}
                className={cn(
                  "inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-[15px] font-semibold transition-colors",
                  actif ? "border-frame bg-frame text-frame-fg" : "border-line bg-surface text-fg-muted hover:text-fg",
                )}
              >
                {f.tone ? <span aria-hidden className={cn(`t-${f.tone}`, "size-2 rounded-full bg-tone")} /> : null}
                {f.label}
                <span className={cn("tabular-nums", actif ? "text-frame-muted" : "text-fg-subtle")}>{n}</span>
              </button>
            );
          })}
        </div>
        <TextField
          label="Rechercher un lot"
          labelHidden
          type="search"
          icon={Search}
          placeholder="Lot, produit, fournisseur…"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          className="lg:ml-auto lg:w-72"
        />
      </div>

      <div className={cn("grid grid-cols-1 items-start gap-6", (vue === "plan" || lot) && "xl:grid-cols-[minmax(0,1fr)_23rem]")}>
        <div className="grid min-w-0 grid-cols-1 gap-6">
          {liste.isPending ? (
            <div className="flex items-center gap-2 py-10 text-sm text-fg-muted">
              <Spinner />
              Chargement des lots…
            </div>
          ) : liste.isError ? (
            <p className="text-sm text-fg-muted">{liste.error.message}</p>
          ) : visibles.length === 0 ? (
            <Card>
              <EmptyState icon={Boxes} title="Aucun lot">
                {recherche || filtre !== "tous" ? "Aucun lot ne correspond à ces critères." : "Les lots apparaissent ici dès leur réception."}
              </EmptyState>
            </Card>
          ) : (
            <>
              <div className="-mb-2 flex flex-wrap items-center justify-between gap-3 px-1">
                              <p className="text-fg-muted">
                <span className="font-bold text-fg tabular-nums">{formatNombre(visibles.length)}</span> lot
                {visibles.length > 1 ? "s" : ""} · <span className="font-bold text-fg tabular-nums">{formatNombre(unites)}</span> unités
                disponibles
              </p>
                <div role="group" aria-label="Présentation" className="inline-flex rounded-lg border border-line-strong bg-surface p-1">
                  {(
                    [
                      ["liste", "Liste"],
                      ["plan", "Plan du magasin"],
                    ] as const
                  ).map(([cle, libelle]) => (
                    <button
                      key={cle}
                      type="button"
                      aria-pressed={vue === cle}
                      onClick={() => setVue(cle)}
                      className={cn(
                        "h-8 rounded-md px-3.5 text-sm font-semibold transition-colors",
                        vue === cle ? "bg-frame text-frame-fg" : "text-fg-muted hover:text-fg",
                      )}
                    >
                      {libelle}
                    </button>
                  ))}
                </div>
              </div>
              {vue === "plan" ? (
                plan(visibles).map(([allee, casiers]) => (
                  <Allee key={allee} allee={allee} casiers={casiers} lotId={lotId} onChoisir={setLotId} />
                ))
              ) : (
                <ListeLots lots={visibles} lotId={lotId} onChoisir={setLotId} />
              )}
            </>
          )}
        </div>

        {large && (vue === "plan" || lot) ? (
          <div className="sticky top-20">
            {lot ? (
              <div className="grid gap-2">
                <button
                  type="button"
                  onClick={() => setLotId(null)}
                  className="justify-self-end font-semibold text-accent-ink underline-offset-4 hover:underline"
                >
                  Fermer la fiche
                </button>
                <Card className="overflow-hidden">
                  <FicheLot key={lot.id} lot={lot} />
                </Card>
              </div>
            ) : (
              <Legende vue={vue} />
            )}
          </div>
        ) : null}
      </div>

      {large ? null : (
        <Sheet open={lot !== null} onClose={() => setLotId(null)} title={lot ? `Lot ${lot.numero_lot}` : "Lot"}>
          {lot ? <FicheLot key={lot.id} lot={lot} dansVolet /> : null}
        </Sheet>
      )}
    </>
  );
}

/* ---------- Liste : un tableau simple, une ligne par lot ---------- */

function ListeLots({ lots, lotId, onChoisir }: { lots: Lot[]; lotId: string | null; onChoisir: (id: string) => void }) {
  return (
    <Card>
      <Table>
        <caption className="sr-only">Lots en stock</caption>
        <THead>
          <Tr>
            <Th>Produit et lot</Th>
            <Th className="hidden xl:table-cell">Emplacement</Th>
            <Th>Péremption</Th>
            <Th numeric>Restant</Th>
            <Th className="hidden xl:table-cell">Statut</Th>
            <Th>
              <span className="sr-only">Fiche</span>
            </Th>
          </Tr>
        </THead>
        <TBody>
          {lots.map((l) => (
            <Tr key={l.id} className={cn(l.id === lotId && "bg-accent-soft")}>
              <Td>
                <span className="font-semibold text-fg">{l.produit_designation}</span>
                <span className="block text-sm text-fg-muted">
                  Lot <NumeroLot>{l.numero_lot}</NumeroLot>
                </span>
                <span className="block text-sm text-fg-muted xl:hidden">{l.emplacement || "Emplacement non renseigné"}</span>
                <span className="mt-1 block xl:hidden">
                  <Badge tone={statutLot[l.statut].tone} dot>
                    {statutLot[l.statut].label}
                  </Badge>
                </span>
              </Td>
              <Td className="hidden font-mono xl:table-cell">{l.emplacement || "—"}</Td>
              <Td>
                <Peremption date={l.date_peremption} />
              </Td>
              <Td numeric>
                <span className="block font-bold">{formatNombre(l.quantite_disponible)}</span>
                <span className="block text-sm whitespace-nowrap text-fg-muted">sur {formatNombre(l.quantite_recue)}</span>
              </Td>
              <Td className="hidden xl:table-cell">
                <Badge tone={statutLot[l.statut].tone} dot>
                  {statutLot[l.statut].label}
                </Badge>
              </Td>
              <Td className="text-right">
                <button
                  type="button"
                  onClick={() => onChoisir(l.id)}
                  aria-label={`Voir la fiche du lot ${l.numero_lot}`}
                  className="font-semibold whitespace-nowrap text-accent-ink underline-offset-4 hover:underline"
                >
                  Voir la fiche
                </button>
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}

/* ---------- Plan du magasin ---------- */

interface AlleeProps {
  allee: string;
  casiers: [string, Lot[]][];
  lotId: string | null;
  onChoisir: (id: string) => void;
}

function Allee({ allee, casiers, lotId, onChoisir }: AlleeProps) {
  const lots = casiers.reduce((t, [, l]) => t + l.length, 0);
  return (
    <section aria-label={allee === "—" ? "Sans emplacement" : `Allée ${allee}`}>
      <header className="mb-3 flex items-center gap-3">
        <span aria-hidden className="grid size-9 place-items-center rounded-lg bg-frame font-mono text-base font-bold text-frame-fg">
          {allee}
        </span>
        <h2 className="text-lg font-bold text-fg">{allee === "—" ? "Sans emplacement" : `Allée ${allee}`}</h2>
        <span className="text-[15px] text-fg-subtle">
          {casiers.length} casier{casiers.length > 1 ? "s" : ""} · {lots} lot{lots > 1 ? "s" : ""}
        </span>
        <span aria-hidden className="h-px flex-1 bg-line" />
      </header>
      <div className="grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(15rem,1fr))]">
        {casiers.map(([casier, contenu]) => (
          <div key={casier} className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
            <p className="flex items-center justify-between border-b border-line bg-surface-2 px-3.5 py-1.5 text-xs text-fg-subtle">
              <span>
                Casier <span className="font-mono font-semibold text-fg">{casier}</span>
              </span>
              <span>{contenu.length > 1 ? `${contenu.length} lots` : "1 lot"}</span>
            </p>
            <ul className="divide-y divide-line">
              {contenu.map((l) => (
                <TuileLot key={l.id} lot={l} actif={l.id === lotId} onChoisir={() => onChoisir(l.id)} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function TuileLot({ lot: l, actif, onChoisir }: { lot: Lot; actif: boolean; onChoisir: () => void }) {
  const tone = teinte(l);
  const code = codePeremption(l.date_peremption);
  const part = l.quantite_recue > 0 ? Math.min(1, l.quantite_disponible / l.quantite_recue) : 0;
  const bloque = l.statut !== "DISPONIBLE";
  return (
    <li>
      <button
        type="button"
        onClick={onChoisir}
        aria-current={actif || undefined}
        aria-label={`Lot ${l.numero_lot}, ${l.produit_designation}`}
        className={cn(
          `t-${tone}`,
          "relative grid w-full gap-1.5 py-3 pr-3.5 pl-4.5 text-left transition-colors hover:bg-surface-2",
          "before:absolute before:inset-y-2 before:left-1.5 before:w-1 before:rounded-full before:bg-tone",
          actif && "bg-accent-soft hover:bg-accent-soft",
        )}
      >
        <span className="flex items-baseline justify-between gap-2">
          <NumeroLot>{l.numero_lot}</NumeroLot>
          {bloque ? <Badge tone={statutLot[l.statut].tone}>{statutLot[l.statut].label}</Badge> : null}
        </span>
        <span className="truncate text-[15px] font-semibold text-fg">{l.produit_designation}</span>
        <span className="flex items-center gap-2">
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3" aria-hidden>
            <span className={cn("transition-[width] duration-500 ease-out block h-full rounded-full", bloque ? "bg-fg-subtle" : "bg-accent")} style={{ width: `${part * 100}%` }} />
          </span>
          <span className="shrink-0 text-xs text-fg-muted tabular-nums">
            <span className="font-semibold text-fg">{formatNombre(l.quantite_disponible)}</span>/{formatNombre(l.quantite_recue)}
          </span>
        </span>
        <span className="text-xs text-fg-muted">
          Exp. {formatDate(l.date_peremption)}
          {code === "CONFORME" ? null : <span className="font-semibold text-tone-ink"> · {delai(l.date_peremption)}</span>}
        </span>
      </button>
    </li>
  );
}

/** Panneau de droite sans lot choisi : ce que disent les couleurs du plan. */
function Legende({ vue }: { vue: "liste" | "plan" }) {
  const lignes: { tone: Tone; titre: string; texte: string }[] = [
    { tone: "green", titre: "Conforme", texte: "Disponible, péremption à plus de 90 jours." },
    { tone: "amber", titre: "À surveiller", texte: "Moins de 90 jours avant péremption, ou lot en quarantaine." },
    { tone: "rose", titre: "Périmé", texte: "Date dépassée : le lot ne peut plus être servi." },
    { tone: "slate", titre: "Retiré", texte: "Sorti du circuit après un rappel ou une décision qualité." },
  ];
  return (
    <Card className="p-5">
      <p className="text-base font-bold text-fg">Ce que disent les couleurs</p>
      <p className="mt-1 text-[15px] text-fg-muted">{vue === "liste" ? "Cliquez sur « Voir la fiche » pour afficher un lot et ses mouvements." : "Cliquez sur un lot du plan pour afficher sa fiche et ses mouvements."}</p>
      <ul className="mt-4 grid gap-3">
        {lignes.map((l) => (
          <li key={l.titre} className="flex gap-3 text-[15px]">
            <span aria-hidden className={cn(`t-${l.tone}`, "mt-0.5 h-8 w-1 shrink-0 rounded-full bg-tone")} />
            <span>
              <span className="font-semibold text-fg">{l.titre}</span>
              <span className="block text-fg-muted">{l.texte}</span>
            </span>
          </li>
        ))}
      </ul>
      {vue === "plan" ? <p className="mt-4 border-t border-line pt-3 text-sm text-fg-subtle">La barre de chaque lot compare le restant à la quantité reçue.</p> : null}
    </Card>
  );
}

/* ---------- Fiche d'un lot ---------- */

function FicheLot({ lot, dansVolet = false }: { lot: Lot; dansVolet?: boolean }) {
  const mouvements = useQuery(mouvementsLotQuery(lot.id));
  const part = lot.quantite_recue > 0 ? Math.min(1, lot.quantite_disponible / lot.quantite_recue) : 0;
  const tone = teinte(lot);
  const infos: [string, string][] = [
    ["Fournisseur", lot.fournisseur_nom],
    ["Emplacement", lot.emplacement || "—"],
    ["Fabrication", lot.date_fabrication ? formatDate(lot.date_fabrication) : "—"],
    ["Reçu le", formatDateHeure(lot.date_reception)],
  ];

  return (
    <div className="grid">
      <header className={cn("border-b border-line", dansVolet ? "pb-4" : "px-5 py-4")}>
        {dansVolet ? null : <NumeroLot>{lot.numero_lot}</NumeroLot>}
        <p className="text-lg font-bold text-fg">{lot.produit_designation}</p>
        <p className="font-mono text-xs text-fg-subtle">{lot.produit_code}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Badge tone={statutLot[lot.statut].tone} dot>
            {statutLot[lot.statut].label}
          </Badge>
          <span className={cn(`t-${tone}`, "text-xs font-semibold text-tone-ink")}>
            Exp. {formatDate(lot.date_peremption)} · {delai(lot.date_peremption)}
          </span>
        </div>
      </header>

      <div className={cn("border-b border-line", dansVolet ? "py-4" : "px-5 py-4")}>
        <p className="flex items-baseline justify-between text-[15px] text-fg-muted">
          Restant
          <span>
            <span className="text-2xl font-bold text-fg tabular-nums">{formatNombre(lot.quantite_disponible)}</span> /{" "}
            {formatNombre(lot.quantite_recue)} reçues
          </span>
        </p>
        <span className="mt-2 block h-2 overflow-hidden rounded-full bg-surface-3" aria-hidden>
          <span className="transition-[width] duration-500 ease-out block h-full rounded-full bg-accent" style={{ width: `${part * 100}%` }} />
        </span>
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-[15px]">
          {infos.map(([terme, valeur]) => (
            <div key={terme}>
              <dt className="text-xs text-fg-subtle">{terme}</dt>
              <dd className="text-fg">{valeur}</dd>
            </div>
          ))}
        </dl>
      </div>

      <section className={dansVolet ? "pt-4" : "px-5 py-4"}>
        <h3 className="mb-3 text-sm font-bold text-fg">Mouvements</h3>
        {mouvements.isPending ? (
          <div className="flex items-center gap-2 py-6 text-sm text-fg-muted">
            <Spinner />
            Chargement…
          </div>
        ) : mouvements.isError ? (
          <p className="text-sm text-fg-muted">{mouvements.error.message}</p>
        ) : (
          <FilMouvements mouvements={mouvements.data} />
        )}
        <p className="mt-3 text-xs text-fg-subtle">Un mouvement n’est jamais modifié ni supprimé.</p>
      </section>
    </div>
  );
}

/** Mouvements d'un lot en chronologie : entrées et sorties sur un même fil. */
function FilMouvements({ mouvements }: { mouvements: MouvementStock[] }) {
  return (
    <ol className="grid">
      {mouvements.map((m, n) => {
        const effet = effetMouvement(m.type, m.quantite);
        const info = typeMouvementInfo[m.type];
        return (
          <li key={m.id} className="relative flex gap-3 pb-4 last:pb-0">
            {n < mouvements.length - 1 ? <span aria-hidden className="absolute top-4 bottom-0 left-[5px] w-px bg-line-strong" /> : null}
            <span aria-hidden className={cn(`t-${info.tone}`, "relative mt-1 size-[11px] shrink-0 rounded-full border-2 border-surface bg-tone")} />
            <div className="min-w-0 flex-1 text-[15px]">
              <p className="flex items-baseline justify-between gap-2">
                <span className="font-semibold text-fg">{info.label}</span>
                <span className={cn("font-bold tabular-nums", effet > 0 ? "t-green text-tone-ink" : "text-fg")}>
                  {effet > 0 ? "+" : "−"}
                  {formatNombre(Math.abs(effet))}
                </span>
              </p>
              <p className="truncate text-fg-muted">{m.motif}</p>
              <p className="text-xs text-fg-subtle">
                {formatDateHeure(m.date_mouvement)} · {m.utilisateur_nom}
                {m.reference ? ` · réf. ${m.reference}` : ""}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Historique d'un lot (RG-06), du plus récent au plus ancien. Utilisé par la traçabilité. */
export function ListeMouvements({ mouvements }: { mouvements: MouvementStock[] }) {
  return (
    <ol className="divide-y divide-line rounded-md border border-line">
      {mouvements.map((m) => {
        const effet = effetMouvement(m.type, m.quantite);
        return (
          <li key={m.id} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 px-3 py-2.5 text-[15px]">
            <div className="flex min-w-0 items-center gap-2">
              <Badge tone={typeMouvementInfo[m.type].tone}>{typeMouvementInfo[m.type].label}</Badge>
              <span className="truncate text-fg">{m.motif}</span>
            </div>
            <span className="text-right font-medium text-fg tabular-nums">
              {effet > 0 ? "+" : "−"}
              {formatNombre(Math.abs(effet))}
            </span>
            <p className="col-span-2 text-xs text-fg-subtle">
              {formatDateHeure(m.date_mouvement)} · {m.utilisateur_nom}
              {m.reference ? ` · réf. ${m.reference}` : ""}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
