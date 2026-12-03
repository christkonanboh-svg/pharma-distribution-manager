import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Bell,
  ChevronRight,
  ClipboardCheck,
  MapPin,
  PackageCheck,
  PackageMinus,
  ShieldAlert,
  Truck,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { tableauDeBordQuery } from "@/api/qualite";
import type { TableauDeBord } from "@/api/types";
import { useMoi } from "@/app/session";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, type Tone } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { Camembert, type Part } from "@/components/ui/Camembert";
import { Card, CardBody } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/Table";
import { aLeDroit, peutOuvrir, type CheminEcran } from "@/domain/permissions";
import { statutCommande } from "@/domain/statuts";
import { etatStockInfo, peremptionInfo, SEUIL_PEREMPTION_JOURS } from "@/domain/stock";
import { cn } from "@/lib/cn";
import { Peremption } from "@/features/stock/StockPage";
import { formatDateHeure, formatFcfa, formatNombre, pluriel } from "@/lib/format";

const jourLong = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const jourComplet = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const jourCourt = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });
const heure = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
const capitaliser = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/**
 * Tableau de bord pensé pour tous : d'abord ce qu'il y a à faire maintenant (une ligne par tâche, avec un bouton),
 * puis la situation du jour en phrases simples, puis les listes détaillées sous forme de tableaux.
 */
export function TableauDeBordPage() {
  const moi = useMoi();
  const donnees = useQuery(tableauDeBordQuery);
  const estLivreur = moi.role === "LIVREUR";
  const voitCommandes = peutOuvrir(moi.role, "/commandes");
  const voitStock = peutOuvrir(moi.role, "/stock");

  return (
    <>
      <PageHeader title="Tableau de bord" description={capitaliser(jourLong.format(new Date()))} />

      {donnees.isPending ? (
        <div className="flex items-center gap-2 py-10 text-sm text-fg-muted">
          <Spinner />
          Chargement…
        </div>
      ) : donnees.isError ? (
        <Card>
          <CardBody className="text-sm text-fg-muted">{donnees.error.message}</CardBody>
        </Card>
      ) : (
        <div className="grid gap-8">
          <AFaire donnees={donnees.data} />
          {estLivreur ? <Itineraire donnees={donnees.data} /> : null}
          {voitCommandes || voitStock ? <Situation donnees={donnees.data} voitCommandes={voitCommandes} voitStock={voitStock} /> : null}
          {voitCommandes || voitStock ? <VueEnsemble donnees={donnees.data} voitCommandes={voitCommandes} voitStock={voitStock} /> : null}
          {voitCommandes ? (
            <div className="grid gap-8 2xl:grid-cols-2">
              <Activite donnees={donnees.data} />
              <DernieresCommandes donnees={donnees.data} />
            </div>
          ) : null}
          {voitStock ? (
            <div className="grid gap-8 2xl:grid-cols-2">
              <AReapprovisionner donnees={donnees.data} />
              <Peremptions donnees={donnees.data} />
            </div>
          ) : null}
        </div>
      )}
    </>
  );
}

/* ---------- Section : titre, phrase d'explication, lien ---------- */

function Section({
  titre,
  explication,
  lien,
  children,
}: {
  titre: string;
  explication?: ReactNode;
  lien?: { vers: CheminEcran; texte: string };
  children: ReactNode;
}) {
  return (
    // Deuxième rangée en 1fr : côte à côte, deux sections ont des cartes de même hauteur.
    <section aria-label={titre} className="grid grid-rows-[auto_1fr] gap-3">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div>
          <h2 className="text-xl font-bold text-fg">{titre}</h2>
          {explication ? <p className="mt-0.5 text-fg-muted">{explication}</p> : null}
        </div>
        {lien ? (
          <Link to={lien.vers} className="inline-flex items-center gap-1 font-semibold text-accent-ink underline-offset-4 hover:underline">
            {lien.texte}
            <ChevronRight className="size-4" strokeWidth={2.25} aria-hidden />
          </Link>
        ) : null}
      </header>
      {children}
    </section>
  );
}

/* ---------- À faire maintenant ---------- */

interface Tache {
  cle: string;
  icone: LucideIcon;
  titre: string;
  /** Phrase dite quand du travail attend ; `rien` quand il n'y en a pas. */
  quand: (n: number) => string;
  rien: string;
  n: number;
  vers: CheminEcran;
  bouton: string;
  /** Teinte quand du travail attend : ambre pour une tâche courante, rose pour une urgence. */
  tone: Tone;
}

function AFaire({ donnees }: { donnees: TableauDeBord }) {
  const moi = useMoi();
  const r = moi.role;
  const i = donnees.indicateurs;
  const estLivreur = r === "LIVREUR";
  const enManque = donnees.stock.sous_seuil + donnees.stock.rupture;

  const taches: Tache[] = [];
  if (aLeDroit(r, "commandes.valider"))
    taches.push({
      cle: "valider", icone: ClipboardCheck, titre: "Valider les commandes reçues", n: i.brouillons, vers: "/commandes",
      quand: (n) => `${pluriel(n, "commande attend", "commandes attendent")} votre accord avant d’être préparée${n > 1 ? "s" : ""}.`,
      rien: "Aucune commande n’attend de validation.", bouton: "Valider", tone: "amber",
    });
  if (aLeDroit(r, "preparation.realiser"))
    taches.push({
      cle: "preparer", icone: PackageCheck, titre: "Préparer les commandes", n: i.a_preparer, vers: "/preparation",
      quand: (n) => `${pluriel(n, "commande validée est", "commandes validées sont")} à sortir des rayons.`,
      rien: "Aucune commande à préparer.", bouton: "Préparer", tone: "amber",
    });
  if (aLeDroit(r, "livraisons.expedier"))
    taches.push({
      cle: "remettre", icone: Truck, titre: "Remettre les commandes aux livreurs", n: i.pretes, vers: "/livraisons",
      quand: (n) => `${pluriel(n, "commande prête attend", "commandes prêtes attendent")} un livreur.`,
      rien: "Aucune commande prête en attente.", bouton: "Remettre", tone: "amber",
    });
  if (aLeDroit(r, "livraisons.confirmer"))
    taches.push({
      cle: "livrer", icone: MapPin, titre: estLivreur ? "Livrer mes commandes" : "Confirmer les livraisons",
      n: estLivreur ? donnees.mes_livraisons.length : i.en_livraison, vers: "/livraisons",
      quand: (n) =>
        estLivreur
          ? `${pluriel(n, "livraison vous est confiée", "livraisons vous sont confiées")}. Confirmez chaque remise au client.`
          : `${pluriel(n, "livraison est", "livraisons sont")} en route.`,
      rien: estLivreur ? "Aucune livraison ne vous est confiée." : "Aucune livraison en route.",
      bouton: estLivreur ? "Mes livraisons" : "Suivre", tone: "blue",
    });
  if (aLeDroit(r, "alertes.traiter"))
    taches.push({
      cle: "alertes", icone: Bell, titre: "Traiter les alertes", n: i.alertes_actives, vers: "/alertes",
      quand: (n) => `${pluriel(n, "alerte de stock ou de péremption est ouverte", "alertes de stock ou de péremption sont ouvertes")}.`,
      rien: "Aucune alerte ouverte.", bouton: "Voir les alertes", tone: "rose",
    });
  if (peutOuvrir(r, "/rappels"))
    taches.push({
      cle: "rappels", icone: ShieldAlert, titre: "Suivre les rappels de lots", n: i.rappels_en_cours, vers: "/rappels",
      quand: (n) => `${pluriel(n, "rappel est", "rappels sont")} en cours : les lots concernés doivent être récupérés.`,
      rien: "Aucun rappel en cours.", bouton: "Voir les rappels", tone: "rose",
    });
  if (peutOuvrir(r, "/stock") && !estLivreur)
    taches.push({
      cle: "reappro", icone: PackageMinus, titre: "Réapprovisionner", n: enManque, vers: "/stock",
      quand: (n) => `${pluriel(n, "produit est", "produits sont")} sous le stock minimum ou en rupture.`,
      rien: "Tous les produits sont au-dessus du stock minimum.", bouton: "Voir le stock", tone: "amber",
    });

  // Les tâches qui attendent quelqu'un passent devant celles où il n'y a rien à faire.
  const triees = [...taches].sort((a, b) => Number(b.n > 0) - Number(a.n > 0));
  const enAttente = taches.filter((t) => t.n > 0).length;

  return (
    <Section
      titre="À faire maintenant"
      explication={enAttente === 0 ? "Tout est à jour. Rien n’attend votre action." : `${pluriel(enAttente, "tâche attend", "tâches attendent")} votre action.`}
    >
      <Card>
        <ul className="divide-y divide-line">
          {triees.map((t) => (
            <LigneTache key={t.cle} tache={t} />
          ))}
        </ul>
      </Card>
    </Section>
  );
}

function LigneTache({ tache: t }: { tache: Tache }) {
  const aFaire = t.n > 0;
  const Icone = t.icone;
  return (
    <li>
      <Link to={t.vers} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4 transition-colors hover:bg-surface-2 sm:flex-nowrap">
        <span
          aria-hidden
          className={cn("grid size-11 shrink-0 place-items-center rounded-lg", aFaire ? `t-${t.tone} tone-soft text-tone-ink` : "bg-surface-2 text-fg-subtle")}
        >
          <Icone className="size-5" strokeWidth={1.9} />
        </span>
        <span className="min-w-0 flex-1 basis-60">
          <span className="block text-base font-bold text-fg">{t.titre}</span>
          <span className="block text-fg-muted">{aFaire ? t.quand(t.n) : t.rien}</span>
        </span>
        {/* Colonnes de largeur fixe : étiquettes et boutons tombent au même endroit d'une ligne à l'autre. */}
        <span className="flex shrink-0 sm:w-32 sm:justify-end">
          {aFaire ? (
            <Badge tone={t.tone} className="text-sm">
              {formatNombre(t.n)} à traiter
            </Badge>
          ) : (
            <Badge tone="green" className="text-sm">
              À jour
            </Badge>
          )}
        </span>
        <span className={buttonClasses(aFaire ? "primary" : "secondary", "md", "w-full justify-center gap-1.5 sm:w-48")}>
          {t.bouton}
          <ChevronRight className="size-4" strokeWidth={2.25} aria-hidden />
        </span>
      </Link>
    </li>
  );
}

/* ---------- Situation du jour ---------- */

function Situation({ donnees, voitCommandes, voitStock }: { donnees: TableauDeBord; voitCommandes: boolean; voitStock: boolean }) {
  const i = donnees.indicateurs;
  const total = donnees.activite.reduce((t, j) => t + j.montant, 0);
  const nombre = donnees.activite.reduce((t, j) => t + j.commandes, 0);
  const chiffres: { valeur: string; texte: string; vers: CheminEcran }[] = [];
  if (voitCommandes) {
    chiffres.push(
      { valeur: formatNombre(i.en_livraison), texte: i.en_livraison > 1 ? "livraisons en route en ce moment" : "livraison en route en ce moment", vers: "/livraisons" },
      { valeur: formatNombre(donnees.livrees_7j), texte: "commandes livrées ces 7 derniers jours", vers: "/livraisons" },
      { valeur: formatFcfa(total), texte: `commandés sur 14 jours (${pluriel(nombre, "commande", "commandes")})`, vers: "/commandes" },
    );
  }
  if (voitStock) {
    chiffres.push({
      valeur: formatNombre(donnees.stock.rupture),
      texte: donnees.stock.rupture > 1 ? "produits en rupture de stock" : "produit en rupture de stock",
      vers: "/stock",
    });
  }
  return (
    <Section titre="Situation du jour">
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {chiffres.map((c) => (
          <li key={c.texte}>
            <Link to={c.vers} className="block h-full rounded-xl border border-line bg-surface px-5 py-4 shadow-card transition-colors hover:border-line-strong">
              <span className="block text-3xl font-bold tracking-tight text-fg tabular-nums">{c.valeur}</span>
              <span className="mt-1 block text-fg-muted">{c.texte}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/* ---------- Vue d'ensemble : camemberts interactifs ---------- */

function VueEnsemble({ donnees, voitCommandes, voitStock }: { donnees: TableauDeBord; voitCommandes: boolean; voitStock: boolean }) {
  const commandes: Part[] = donnees.repartition.commandes.map((c) => ({
    cle: c.statut,
    libelle: statutCommande[c.statut].label,
    valeur: c.n,
    tone: statutCommande[c.statut].tone,
    vers: "/commandes",
  }));
  const produits: Part[] = (["EN_STOCK", "SOUS_SEUIL", "RUPTURE"] as const).map((e) => ({
    cle: e,
    libelle: etatStockInfo[e].label,
    valeur: e === "EN_STOCK" ? donnees.stock.en_stock : e === "SOUS_SEUIL" ? donnees.stock.sous_seuil : donnees.stock.rupture,
    tone: etatStockInfo[e].tone,
    vers: "/stock",
  }));
  const lots: Part[] = donnees.repartition.peremption.map((p) => ({
    cle: p.code,
    libelle: peremptionInfo[p.code].label,
    valeur: p.n,
    tone: peremptionInfo[p.code].tone,
    vers: "/alertes",
  }));
  const cartes: { titre: string; explication: string; unite: string; parts: Part[] }[] = [];
  if (voitCommandes)
    cartes.push({ titre: "Commandes par statut", explication: "Où en sont les commandes en cours (hors annulées).", unite: "commandes", parts: commandes });
  if (voitStock)
    cartes.push(
      { titre: "État du stock", explication: "Produits actifs selon leur niveau de stock.", unite: "produits", parts: produits },
      { titre: "Péremption des lots", explication: `Lots en stock : conformes, à surveiller (moins de ${SEUIL_PEREMPTION_JOURS} jours) ou périmés.`, unite: "lots", parts: lots },
    );
  return (
    <Section titre="Vue d’ensemble" explication="Survolez une part pour voir le détail, cliquez dessus pour ouvrir l’écran correspondant.">
      <div className="grid gap-6 xl:grid-cols-2 2xl:grid-cols-3">
        {cartes.map((c) => (
          <Card key={c.titre} className="min-w-0 p-5">
            <h3 className="text-lg font-bold text-fg">{c.titre}</h3>
            <p className="mt-0.5 mb-4 text-fg-muted">{c.explication}</p>
            <Camembert parts={c.parts} unite={c.unite} titre={c.titre} />
          </Card>
        ))}
      </div>
    </Section>
  );
}

/* ---------- Commandes reçues sur 14 jours : histogramme simple ---------- */

/**
 * Une seule série, de petits nombres entiers : des colonnes fines (24 px au plus, arrondies en haut, carrées
 * sur la ligne de base), la valeur écrite au-dessus des seuls jours qui en ont une — un jour sans commande
 * n'a ni colonne ni « 0 » —, et le détail (date complète, montant) au survol ou au focus de chaque jour.
 * La phrase du haut dit ce qu'il faut retenir ; la ligne du bas dit où en est aujourd'hui.
 */
function Activite({ donnees }: { donnees: TableauDeBord }) {
  const jours = donnees.activite.map((j) => ({ ...j, date: new Date(`${j.jour}T00:00:00`) }));
  const dernier = jours.length - 1;
  const auj = jours[dernier];
  const total = jours.reduce((t, j) => t + j.commandes, 0);
  const max = Math.max(1, ...jours.map((j) => j.commandes));
  const pic = jours.reduce<(typeof jours)[number] | undefined>((a, j) => (!a || j.commandes > a.commandes ? j : a), undefined);
  const resume =
    total === 0 || !pic
      ? "Aucune commande reçue ces 14 derniers jours."
      : `${pluriel(total, "commande reçue", "commandes reçues")} en 14 jours. Jour le plus chargé : ${jourComplet.format(pic.date)}, avec ${pluriel(pic.commandes, "commande", "commandes")}.`;
  return (
    <Section titre="Commandes reçues ces 14 derniers jours" explication={resume} lien={{ vers: "/commandes", texte: "Toutes les commandes" }}>
      <Card className="flex h-full flex-col px-5 pt-6 pb-4">
        <ol aria-label="Commandes reçues chaque jour" className="grid min-h-52 flex-1 grid-cols-14 gap-1 border-b border-line-strong">
          {jours.map((j, n) => {
            const part = (j.commandes / max) * 100;
            const bord = n < 2 ? "left-0" : n > dernier - 2 ? "right-0" : "left-1/2 -translate-x-1/2";
            const libelle = `${capitaliser(jourComplet.format(j.date))}${n === dernier ? " (aujourd’hui)" : ""} : ${pluriel(j.commandes, "commande", "commandes")}`;
            return (
              <li
                key={j.jour}
                tabIndex={0}
                aria-label={`${libelle}, ${formatFcfa(j.montant)}`}
                className={cn("group relative rounded-t-md pt-7 outline-offset-2", n === dernier && "bg-accent/[0.07] dark:bg-accent/10")}
              >
                <div className="relative h-full">
                  {j.commandes > 0 ? (
                    <>
                      <span
                        aria-hidden
                        className="absolute inset-x-0 text-center text-sm font-bold text-fg tabular-nums"
                        style={{ bottom: `calc(${part}% + 0.25rem)` }}
                      >
                        {j.commandes}
                      </span>
                      <span
                        aria-hidden
                        className={cn(
                          "absolute bottom-0 left-1/2 w-[min(100%,1.5rem)] -translate-x-1/2 rounded-t transition-[height] duration-500 ease-out",
                          n === dernier ? "bg-accent" : "bg-accent/45 group-hover:bg-accent/70 dark:bg-accent/55",
                        )}
                        style={{ height: `${part}%` }}
                      />
                    </>
                  ) : null}
                  <span
                    aria-hidden
                    className={cn(
                      "pointer-events-none absolute z-10 hidden w-max rounded-md bg-fg px-2.5 py-1.5 text-xs text-canvas shadow-pop group-hover:block group-focus-visible:block",
                      bord,
                    )}
                    style={{ bottom: `calc(${part}% + 1.75rem)` }}
                  >
                    <span className="block font-semibold">{capitaliser(jourComplet.format(j.date))}</span>
                    {pluriel(j.commandes, "commande", "commandes")} · {formatFcfa(j.montant)}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
        <ol aria-hidden className="mt-2 grid grid-cols-14 gap-1">
          {jours.map((j, n) => (
            <li key={j.jour} className={cn("text-center text-xs leading-tight", n === dernier ? "font-bold text-accent-ink" : "text-fg-muted")}>
              <span className="block">{jourCourt.format(j.date)}</span>
              <span className="block tabular-nums">{j.date.getDate()}</span>
            </li>
          ))}
        </ol>
        {auj ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-fg-muted">
            <span aria-hidden className="size-2.5 shrink-0 rounded-sm bg-accent" />
            Aujourd’hui, {jourComplet.format(auj.date)} :{" "}
            {auj.commandes ? pluriel(auj.commandes, "commande reçue", "commandes reçues") : "aucune commande pour l’instant"}.
          </p>
        ) : null}
      </Card>
    </Section>
  );
}

/* ---------- Dernières commandes ---------- */

function DernieresCommandes({ donnees }: { donnees: TableauDeBord }) {
  return (
    <Section
      titre="Dernières commandes"
      explication="Les cinq commandes les plus récentes et où elles en sont."
      lien={{ vers: "/commandes", texte: "Toutes les commandes" }}
    >
      <Card className="h-full">
        <Table>
          <caption className="sr-only">Dernières commandes</caption>
          <THead>
            <Tr>
              <Th>Reçue le</Th>
              <Th>Client</Th>
              <Th numeric>Montant</Th>
              <Th>Où en est-elle ?</Th>
            </Tr>
          </THead>
          <TBody>
            {donnees.dernieres_commandes.map((c) => {
              const s = statutCommande[c.statut];
              return (
                <Tr key={c.id}>
                  <Td className="whitespace-nowrap text-fg-muted">{formatDateHeure(c.date_commande)}</Td>
                  <Td>
                    <span className="font-semibold text-fg">{c.client_nom}</span>
                    <span className="block font-mono text-xs text-fg-subtle">{c.numero}</span>
                  </Td>
                  <Td numeric className="whitespace-nowrap">
                    {formatFcfa(c.montant_total)}
                  </Td>
                  <Td>
                    <Badge tone={s.tone} dot>
                      {s.label}
                    </Badge>
                  </Td>
                </Tr>
              );
            })}
          </TBody>
        </Table>
      </Card>
    </Section>
  );
}

/* ---------- Produits à réapprovisionner ---------- */

function AReapprovisionner({ donnees }: { donnees: TableauDeBord }) {
  const { critiques } = donnees.stock;
  return (
    <Section
      titre="Produits à réapprovisionner"
      explication="Produits sous leur stock minimum ou en rupture, du plus urgent au moins urgent."
      lien={{ vers: "/stock", texte: "Tout le stock" }}
    >
      <Card className="h-full">
        {critiques.length === 0 ? (
          <CardBody className="text-fg-muted">Tous les produits sont au-dessus de leur stock minimum.</CardBody>
        ) : (
          <Table>
            <caption className="sr-only">Produits à réapprovisionner</caption>
            <THead>
              <Tr>
                <Th>Produit</Th>
                <Th numeric>En stock</Th>
                <Th numeric>Minimum</Th>
                <Th>État</Th>
              </Tr>
            </THead>
            <TBody>
              {critiques.map((p) => (
                <Tr key={p.id}>
                  <Td>
                    <span className="font-semibold text-fg">{p.designation}</span>
                    <span className="block font-mono text-xs text-fg-subtle">{p.code}</span>
                  </Td>
                  <Td numeric className="font-bold">
                    {formatNombre(p.stock_disponible)}
                  </Td>
                  <Td numeric className="text-fg-muted">
                    {formatNombre(p.seuil_stock_minimal)}
                  </Td>
                  <Td>
                    <Badge tone={etatStockInfo[p.etat_stock].tone} dot>
                      {etatStockInfo[p.etat_stock].label}
                    </Badge>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </Section>
  );
}

/* ---------- Lots qui périment bientôt ---------- */

function Peremptions({ donnees }: { donnees: TableauDeBord }) {
  const lots = donnees.lots_a_surveiller;
  return (
    <Section
      titre="Lots qui périment bientôt"
      explication={`Lots en stock déjà périmés ou qui périment dans moins de ${SEUIL_PEREMPTION_JOURS} jours.`}
      lien={{ vers: "/alertes", texte: "Voir les alertes" }}
    >
      <Card className="h-full">
        {lots.length === 0 ? (
          <CardBody className="text-fg-muted">Aucun lot en stock n’approche de sa date de péremption.</CardBody>
        ) : (
          <Table>
            <caption className="sr-only">Lots qui périment bientôt</caption>
            <THead>
              <Tr>
                <Th>Produit et lot</Th>
                <Th numeric>Quantité</Th>
                <Th>Péremption</Th>
              </Tr>
            </THead>
            <TBody>
              {lots.map((l) => (
                <Tr key={l.id}>
                  <Td>
                    <span className="font-semibold text-fg">{l.produit_designation}</span>
                    <span className="block font-mono text-xs whitespace-nowrap text-fg-subtle">Lot {l.numero_lot}</span>
                  </Td>
                  <Td numeric>{formatNombre(l.quantite_disponible)}</Td>
                  <Td>
                    <Peremption date={l.date_peremption} />
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </Section>
  );
}

/* ---------- Livreur : ses arrêts ---------- */

function Itineraire({ donnees }: { donnees: TableauDeBord }) {
  const arrets = donnees.mes_livraisons;
  return (
    <Section
      titre="Mes arrêts"
      explication="Dans l’ordre des départs. Ouvrez « Mes livraisons » pour confirmer chaque remise."
      lien={{ vers: "/livraisons", texte: "Mes livraisons" }}
    >
      <Card>
        {arrets.length === 0 ? (
          <CardBody className="text-fg-muted">Aucune livraison ne vous est confiée pour le moment.</CardBody>
        ) : (
          <ol className="divide-y divide-line">
            {arrets.map((l, n) => (
              <li key={l.id} className="flex items-start gap-4 px-5 py-4">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-base font-bold text-accent-fg">{n + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-base font-bold text-fg">{l.client_nom}</p>
                  <p className="flex items-start gap-1.5 text-fg-muted">
                    <MapPin className="mt-1 size-4 shrink-0" strokeWidth={1.9} aria-hidden />
                    {l.adresse}
                  </p>
                  <p className="mt-1 text-sm text-fg-subtle">
                    Commande <span className="font-mono">{l.commande_numero}</span> · partie à {heure.format(new Date(l.date_depart))}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </Section>
  );
}
