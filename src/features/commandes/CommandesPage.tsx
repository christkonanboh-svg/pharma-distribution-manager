import { useQuery } from "@tanstack/react-query";
import { Ban, Check, ClipboardList, Pencil, Plus, Quote, Search } from "lucide-react";
import { useState } from "react";
import { commandeQuery, commandesQuery, useActionCommande } from "@/api/commandes";
import type { Commande } from "@/api/types";
import { useMoi } from "@/app/session";
import { PageHeader } from "@/components/layout/PageHeader";
import { Annonce, useAnnonce } from "@/components/liste/Annonce";
import { EtatListe } from "@/components/liste/EtatListe";
import { Badge } from "@/components/ui/Badge";
import { Pastilles } from "@/components/ui/Pastilles";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dialog, Sheet } from "@/components/ui/Dialog";
import { TextField } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { etapesCommande, peutPasser } from "@/domain/commandes";
import { aLeDroit } from "@/domain/permissions";
import { statutCommande, type StatutCommande } from "@/domain/statuts";
import { cn } from "@/lib/cn";
import { formatDateHeure, formatFcfa, formatNombre } from "@/lib/format";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { useValeurPosee } from "@/lib/useValeurPosee";
import { FormulaireCommande } from "./FormulaireCommande";

export { SuiviCommande } from "@/components/commandes/Parcours";

type Filtre = StatutCommande | "TOUTES";
type Saisie = { commande?: Commande };

/** Commandes des clients (F-09 à F-13) : le circuit en tête, la liste à gauche, le dossier ouvert à droite. */
export function CommandesPage() {
  const moi = useMoi();
  const large = useMediaQuery("(min-width: 64rem)");
  const peutCreer = aLeDroit(moi.role, "commandes.creer");
  const [filtre, setFiltre] = useState<Filtre>("TOUTES");
  const [recherche, setRecherche] = useState("");
  const [choisie, setChoisie] = useState<string | null>(null);
  const [saisie, setSaisie] = useState<Saisie | null>(null);
  const { annonce, confirmer, signaler, fermer } = useAnnonce();

  const toutes = useQuery(commandesQuery({}));
  const liste = useQuery(
    commandesQuery({ statut: filtre === "TOUTES" ? undefined : filtre, search: useValeurPosee(recherche) || undefined }),
  );
  const comptes = (toutes.data?.results ?? []).reduce<Partial<Record<StatutCommande, number>>>(
    (acc, c) => ({ ...acc, [c.statut]: (acc[c.statut] ?? 0) + 1 }),
    {},
  );
  // Grand écran : le premier dossier de la liste s'ouvre tout seul.
  const resultats = liste.data?.results ?? [];
  const ouverte = choisie && resultats.some((c) => c.id === choisie) ? choisie : large ? (resultats[0]?.id ?? null) : choisie;
  const message = (ok: boolean, texte: string) => (ok ? confirmer(texte) : signaler(texte));

  return (
    <>
      <PageHeader
        title="Commandes"
        description="Pharmacies et structures de santé, du brouillon à la livraison."
        actions={
          peutCreer ? (
            <Button variant="primary" icon={Plus} onClick={() => setSaisie({})}>
              Nouvelle commande
            </Button>
          ) : null
        }
      />
      <Annonce annonce={annonce} onClose={fermer} />

      <BarreCircuit filtre={filtre} comptes={comptes} total={toutes.data?.results.length} onChange={setFiltre} />

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,23rem)_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <div className="border-b border-line p-3">
            <TextField
              label="Rechercher une commande"
              labelHidden
              type="search"
              icon={Search}
              placeholder="Numéro, client…"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
            />
          </div>
          <EtatListe
            requete={liste}
            chargement="Chargement des commandes…"
            unite={["commande", "commandes"]}
            icone={ClipboardList}
            vide={{ titre: "Aucune commande ici", texte: "Les commandes de cette étape apparaîtront ici." }}
            filtresActifs={Boolean(recherche)}
            onEffacerFiltres={() => setRecherche("")}
          >
            {(commandes) => (
              <ul className="divide-y divide-line">
                {commandes.map((c) => (
                  <li key={c.id}>
                    <LigneCommande commande={c} choisie={c.id === ouverte} onChoisir={() => setChoisie(c.id)} />
                  </li>
                ))}
              </ul>
            )}
          </EtatListe>
        </Card>

        {large ? (
          <Card className="sticky top-20 flex max-h-[calc(100dvh-6.5rem)] flex-col overflow-hidden">
            {ouverte ? (
              <Dossier key={ouverte} id={ouverte} onModifier={(c) => setSaisie({ commande: c })} onMessage={message} />
            ) : (
              <p className="px-6 py-16 text-center text-sm text-fg-muted">Choisissez une commande pour ouvrir son dossier.</p>
            )}
          </Card>
        ) : null}
      </div>

      {/* Petit écran : le dossier glisse depuis la droite. */}
      <Sheet
        open={!large && choisie !== null}
        onClose={() => setChoisie(null)}
        title="Dossier de commande"
        hideHeader
        width="max-w-xl"
        bodyClassName="flex flex-col p-0"
      >
        {!large && choisie ? (
          <Dossier
            key={choisie}
            id={choisie}
            onFermer={() => setChoisie(null)}
            onModifier={(c) => setSaisie({ commande: c })}
            onMessage={message}
          />
        ) : null}
      </Sheet>

      <Sheet
        open={saisie !== null}
        onClose={() => setSaisie(null)}
        width="max-w-2xl"
        bodyClassName="flex flex-col"
        title={saisie?.commande ? `Modifier ${saisie.commande.numero}` : "Nouvelle commande"}
      >
        {saisie ? (
          <FormulaireCommande
            key={saisie.commande?.id ?? "nouvelle"}
            commande={saisie.commande}
            onClose={() => setSaisie(null)}
            onSaved={(c, creation) => {
              confirmer(creation ? `Commande ${c.numero} enregistrée en brouillon.` : `Commande ${c.numero} mise à jour.`);
              setSaisie(null);
              setFiltre("TOUTES");
              setChoisie(c.id);
            }}
          />
        ) : null}
      </Sheet>
    </>
  );
}

/* ---------- Filtres : une étiquette claire par étape, avec son nombre ---------- */

interface BarreProps {
  filtre: Filtre;
  comptes: Partial<Record<StatutCommande, number>>;
  total: number | undefined;
  onChange: (f: Filtre) => void;
}

function BarreCircuit({ filtre, comptes, total, onChange }: BarreProps) {
  return (
    <Pastilles
      titre="Afficher"
      valeur={filtre}
      onChange={onChange}
      options={[
        { id: "TOUTES", label: "Toutes", n: total, attendu: true },
        ...etapesCommande.map((s) => ({ id: s as Filtre, label: statutCommande[s].label, n: comptes[s] ?? 0 })),
        { id: "ANNULEE", label: "Annulées", n: comptes.ANNULEE ?? 0 },
      ]}
    />
  );
}

/* ---------- Ligne de la liste ---------- */

const ilYa = new Intl.RelativeTimeFormat("fr-FR", { numeric: "auto" });

function depuis(iso: string): string {
  const minutes = Math.round((Date.parse(iso) - Date.now()) / 60_000);
  if (Math.abs(minutes) < 60) return ilYa.format(minutes, "minute");
  const heures = Math.round(minutes / 60);
  if (Math.abs(heures) < 24) return ilYa.format(heures, "hour");
  return ilYa.format(Math.round(heures / 24), "day");
}

function LigneCommande({ commande: c, choisie, onChoisir }: { commande: Commande; choisie: boolean; onChoisir: () => void }) {
  const s = statutCommande[c.statut];
  return (
    <button
      type="button"
      onClick={onChoisir}
      aria-current={choisie || undefined}
      className={cn(
        "relative grid w-full gap-1 px-4 py-3.5 text-left transition-colors",
        choisie ? "bg-accent-soft" : "hover:bg-surface-2",
      )}
    >
      {choisie ? <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-accent" /> : null}
      <span className="flex items-baseline justify-between gap-3 text-xs text-fg-subtle">
        <span className="font-mono">{c.numero}</span>
        <span>reçue {depuis(c.date_commande)}</span>
      </span>
      <span className="truncate text-sm font-semibold text-fg">{c.client_nom}</span>
      <span className="mt-1 flex items-center gap-2.5">
        <Badge tone={s.tone} dot>
          {s.label}
        </Badge>
        <span className="ml-auto text-[15px] font-semibold text-fg tabular-nums">{formatFcfa(c.montant_total)}</span>
      </span>
    </button>
  );
}

/* ---------- Dossier de la commande ---------- */

interface DossierProps {
  id: string;
  onModifier: (c: Commande) => void;
  onMessage: (ok: boolean, texte: string) => void;
  onFermer?: () => void;
}

function Dossier({ id, onModifier, onMessage, onFermer }: DossierProps) {
  const moi = useMoi();
  const requete = useQuery(commandeQuery(id));
  const action = useActionCommande();
  const [aAnnuler, setAAnnuler] = useState(false);

  if (requete.isPending) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-fg-muted">
        <Spinner />
        Chargement du dossier…
      </div>
    );
  }
  if (requete.isError) return <p className="px-6 py-10 text-sm text-fg-muted">{requete.error.message}</p>;

  const c = requete.data;
  const s = statutCommande[c.statut];
  const brouillon = c.statut === "BROUILLON";
  const peutModifier = brouillon && aLeDroit(moi.role, "commandes.creer");
  const peutValider = peutPasser(c.statut, "VALIDEE") && aLeDroit(moi.role, "commandes.valider");
  const peutAnnuler = peutPasser(c.statut, "ANNULEE") && aLeDroit(moi.role, "commandes.annuler");
  const reserve = c.statut === "VALIDEE" || c.statut === "EN_PREPARATION";
  const suivi: "Réservé" | "Servi" | null = reserve ? "Réservé" : brouillon || c.statut === "ANNULEE" ? null : "Servi";
  const reliquat = suivi
    ? c.lignes.reduce((t, l) => t + Math.max(0, l.quantite_demandee - (reserve ? l.quantite_reservee : l.quantite_servie)), 0)
    : 0;

  function lancer(nom: "valider" | "annuler") {
    action.mutate(
      { id: c.id, action: nom },
      {
        onSuccess: (maj) => {
          setAAnnuler(false);
          if (nom === "annuler") return onMessage(true, `Commande ${maj.numero} annulée.`);
          const manque = maj.lignes.some((l) => l.quantite_reservee < l.quantite_demandee);
          onMessage(true, `Commande ${maj.numero} validée${manque ? " avec un reliquat : le stock ne couvre pas tout." : ", stock réservé."}`);
        },
        onError: (e) => {
          setAAnnuler(false);
          onMessage(false, e.message);
        },
      },
    );
  }

  return (
    <>
      <header className="border-b border-line px-6 pt-5 pb-5">
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-[15px] text-fg-subtle">{c.numero}</span>
          <div className="flex items-center gap-2">
            <Badge tone={s.tone} dot>
              {s.label}
            </Badge>
            {onFermer ? (
              <Button size="sm" variant="ghost" onClick={onFermer}>
                Fermer
              </Button>
            ) : null}
          </div>
        </div>
        <h2 className="mt-1.5 text-xl font-bold tracking-tight text-fg">{c.client_nom}</h2>
        <p className="mt-1 text-[15px] text-fg-muted">
          Reçue le {formatDateHeure(c.date_commande)} · {c.lignes.length} produit{c.lignes.length > 1 ? "s" : ""} ·{" "}
          <span className="font-semibold text-fg tabular-nums">{formatFcfa(c.montant_total)}</span>
        </p>
      </header>

      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <div className="grid gap-x-8 gap-y-6 px-6 py-6 xl:grid-cols-[13rem_minmax(0,1fr)]">
          <section aria-label="Parcours de la commande">
            <h3 className="mb-4 text-xs font-semibold text-fg-subtle">Parcours</h3>
            <Parcours commande={c} />
          </section>

          <section aria-label="Produits commandés" className="min-w-0">
            <div className="mb-3 flex items-baseline justify-between">
              <h3 className="text-xs font-semibold text-fg-subtle">Produits</h3>
              {suivi ? <span className="text-xs text-fg-subtle">{suivi} / demandé</span> : null}
            </div>
            <ul className="divide-y divide-line rounded-lg border border-line">
              {c.lignes.map((l) => {
                const fait = suivi === "Réservé" ? l.quantite_reservee : l.quantite_servie;
                const ratio = l.quantite_demandee ? fait / l.quantite_demandee : 0;
                const manque = suivi !== null && fait < l.quantite_demandee;
                return (
                  <li key={l.id} className="px-4 py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="min-w-0 truncate text-sm font-semibold text-fg">{l.produit_designation}</p>
                      <p className="shrink-0 text-sm text-fg tabular-nums">{formatFcfa(l.quantite_demandee * l.prix_unitaire)}</p>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-3 text-xs text-fg-subtle">
                      <span>
                        <span className="font-mono">{l.produit_code}</span> · {formatFcfa(l.prix_unitaire)} l’unité
                      </span>
                      <span className={cn("tabular-nums", manque && "t-amber font-semibold text-tone-ink")}>
                        {suivi ? `${formatNombre(fait)} / ` : "× "}
                        {formatNombre(l.quantite_demandee)}
                      </span>
                    </div>
                    {suivi ? (
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                        <div
                          className={cn("transition-[width] duration-500 ease-out h-full rounded-full", manque ? "t-amber bg-tone" : "bg-accent")}
                          style={{ width: `${Math.min(100, ratio * 100)}%` }}
                        />
                      </div>
                    ) : null}
                  </li>
                );
              })}
              <li className="flex items-baseline justify-between bg-surface-2 px-4 py-3">
                <span className="text-sm text-fg-muted">Total</span>
                <span className="text-base font-bold text-fg tabular-nums">{formatFcfa(c.montant_total)}</span>
              </li>
            </ul>

            {reliquat > 0 ? (
              <p className="t-amber tone-soft mt-3 rounded-lg border px-3 py-2.5 text-[15px] text-tone-ink">
                Reliquat de {formatNombre(reliquat)} unité{reliquat > 1 ? "s" : ""} : le stock disponible ne couvre pas toute la commande
                (F-13).
              </p>
            ) : null}
            {c.remarques ? (
              <blockquote className="mt-3 flex gap-2.5 rounded-lg bg-surface-2 px-3.5 py-3 text-[15px] text-fg">
                <Quote className="mt-0.5 size-3.5 shrink-0 text-fg-subtle" strokeWidth={2} aria-hidden />
                {c.remarques}
              </blockquote>
            ) : null}
            {brouillon && !peutValider && !peutModifier ? (
              <p className="mt-3 text-[15px] text-fg-muted">Brouillon en attente de validation par le commercial ou le pharmacien.</p>
            ) : null}
          </section>
        </div>
      </div>

      {peutModifier || peutValider || peutAnnuler ? (
        <footer className="flex flex-wrap justify-end gap-2 border-t border-line bg-surface px-6 py-3">
          {peutAnnuler ? (
            <Button icon={Ban} onClick={() => setAAnnuler(true)} disabled={action.isPending} className="mr-auto">
              Annuler la commande
            </Button>
          ) : null}
          {peutModifier ? (
            <Button icon={Pencil} onClick={() => onModifier(c)} disabled={action.isPending}>
              Modifier
            </Button>
          ) : null}
          {peutValider ? (
            <Button variant="primary" icon={Check} loading={action.isPending} onClick={() => lancer("valider")}>
              Valider et réserver
            </Button>
          ) : null}
        </footer>
      ) : null}

      <Dialog
        open={aAnnuler}
        onClose={() => setAAnnuler(false)}
        size="sm"
        title={`Annuler ${c.numero} ?`}
        description={
          c.statut === "VALIDEE"
            ? "Le stock réservé sera libéré. Une commande annulée ne peut pas être rouverte."
            : "Une commande annulée ne peut pas être rouverte."
        }
        footer={
          <>
            <Button onClick={() => setAAnnuler(false)} disabled={action.isPending}>
              Garder
            </Button>
            <Button variant="danger" loading={action.isPending} onClick={() => lancer("annuler")}>
              Annuler la commande
            </Button>
          </>
        }
      />
    </>
  );
}

/** Parcours vertical : chaque étape franchie, avec ce que l'on sait d'elle. */
function Parcours({ commande: c }: { commande: Commande }) {
  const annulee = c.statut === "ANNULEE";
  const courant = annulee ? 0 : etapesCommande.indexOf(c.statut);
  const precision: Partial<Record<StatutCommande, string>> = {
    BROUILLON: `${formatDateHeure(c.date_commande)} · ${c.cree_par_nom}`,
    VALIDEE: c.date_validation ? `${formatDateHeure(c.date_validation)} · stock réservé` : undefined,
    EN_PREPARATION: c.preparateur_nom ? `Par ${c.preparateur_nom}` : undefined,
  };
  const etapes: { cle: string; libelle: string; detail?: string; etat: "fait" | "ici" | "a_venir" | "annule" }[] = annulee
    ? [
        { cle: "BROUILLON", libelle: "Brouillon", detail: precision.BROUILLON, etat: "fait" },
        { cle: "ANNULEE", libelle: "Annulée", detail: "La commande est close.", etat: "annule" },
      ]
    : etapesCommande.map((e, i) => ({
        cle: e,
        libelle: statutCommande[e].label,
        detail: i <= courant ? precision[e] : undefined,
        etat: i < courant ? "fait" : i === courant ? "ici" : "a_venir",
      }));

  return (
    <ol>
      {etapes.map((e, i) => (
        <li key={e.cle} className="relative flex gap-3 pb-5 last:pb-0">
          {i < etapes.length - 1 ? (
            <span
              aria-hidden
              className={cn("absolute top-5 bottom-0 left-[9px] w-0.5", e.etat === "fait" ? "bg-accent" : "bg-line")}
            />
          ) : null}
          <span
            aria-hidden
            className={cn(
              "relative z-10 grid size-5 shrink-0 place-items-center rounded-full border-2",
              e.etat === "fait" && "border-accent bg-accent text-accent-fg",
              e.etat === "ici" && "border-accent bg-surface",
              e.etat === "a_venir" && "border-line-strong bg-surface",
              e.etat === "annule" && "t-rose border-tone bg-tone text-white",
            )}
          >
            {e.etat === "fait" ? <Check className="size-3" strokeWidth={3} /> : null}
            {e.etat === "ici" ? <span className="size-2 rounded-full bg-accent" /> : null}
            {e.etat === "annule" ? <Ban className="size-3" strokeWidth={3} /> : null}
          </span>
          <div className="-mt-0.5 min-w-0" aria-current={e.etat === "ici" ? "step" : undefined}>
            <p
              className={cn(
                "text-[15px]",
                e.etat === "ici" ? "font-bold text-fg" : e.etat === "a_venir" ? "text-fg-subtle" : "font-semibold text-fg",
                e.etat === "annule" && "t-rose text-tone-ink",
              )}
            >
              {e.libelle}
            </p>
            {e.detail ? <p className="text-xs text-fg-subtle">{e.detail}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
