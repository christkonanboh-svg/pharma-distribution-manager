import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Ban, Mail, MapPin, Pencil, Phone, Plus, RotateCcw, Search, Store, UserRound } from "lucide-react";
import { useState, type ReactNode } from "react";
import { commandesQuery } from "@/api/commandes";
import { clients } from "@/api/ressources";
import type { Client, TypeClient } from "@/api/types";
import { useMoi } from "@/app/session";
import { PageHeader } from "@/components/layout/PageHeader";
import { Annonce, useAnnonce } from "@/components/liste/Annonce";
import { EtatListe } from "@/components/liste/EtatListe";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Dialog";
import { SelectField, TextField } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { aLeDroit, peutOuvrir } from "@/domain/permissions";
import { statutCommande } from "@/domain/statuts";
import { FormulaireTiers, genres, typesClient, type Edition, type Tiers } from "@/features/referentiels/TiersPage";
import { cn } from "@/lib/cn";
import { formatDateHeure, formatFcfa, formatNombre, initiales } from "@/lib/format";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { useValeurPosee } from "@/lib/useValeurPosee";

const typesFiltre: { id: "" | TypeClient; label: string }[] = [
  { id: "", label: "Tous" },
  { id: "PHARMACIE", label: "Pharmacies" },
  { id: "STRUCTURE_SANTE", label: "Structures de santé" },
];

/** Clients (F-06, F-14, F-25) : un annuaire à gauche, la fiche et l'activité du client à droite. */
export function ClientsPage() {
  const moi = useMoi();
  const large = useMediaQuery("(min-width: 64rem)");
  const peutGerer = aLeDroit(moi.role, "clients.gerer");
  const [recherche, setRecherche] = useState("");
  const [type, setType] = useState<"" | TypeClient>("");
  const [actif, setActif] = useState("true");
  const [choisi, setChoisi] = useState<string | null>(null);
  const [edition, setEdition] = useState<Edition | null>(null);
  const { annonce, confirmer, signaler, fermer } = useAnnonce();

  const liste = useQuery(
    clients.liste({ search: useValeurPosee(recherche) || undefined, type: type || undefined, actif: actif || undefined }),
  );
  const resultats = liste.data?.results ?? [];
  const ouvert = resultats.find((c) => c.id === choisi) ?? (large ? resultats[0] : undefined);
  const filtresActifs = Boolean(recherche || type || actif !== "true");

  const fiche = (c: Client, fermerFiche?: () => void) => (
    <FicheClient
      key={c.id}
      client={c}
      peutGerer={peutGerer}
      onModifier={() => setEdition({ mode: "modification", tiers: c as Tiers })}
      onMessage={(ok, t) => (ok ? confirmer(t) : signaler(t))}
      onFermer={fermerFiche}
    />
  );

  return (
    <>
      <PageHeader
        title="Clients"
        description="Pharmacies et structures de santé livrées par la DPCI. Cliquez sur un client pour voir ses coordonnées et ses commandes."
        actions={
          peutGerer ? (
            <Button variant="primary" icon={Plus} onClick={() => setEdition({ mode: "creation" })}>
              Ajouter un client
            </Button>
          ) : null
        }
      />
      <Annonce annonce={annonce} onClose={fermer} />

      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center">
        <span className="shrink-0 font-semibold text-fg">Afficher :</span>
        <div role="group" aria-label="Type de client" className="inline-flex shrink-0 self-start rounded-lg border border-line-strong bg-surface p-1 md:self-auto">
          {typesFiltre.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={type === t.id}
              onClick={() => setType(t.id)}
              className={cn(
                "h-9 rounded-md px-3.5 font-semibold whitespace-nowrap transition-colors",
                type === t.id ? "bg-accent text-accent-fg" : "text-fg-muted hover:text-fg",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <TextField
          label="Rechercher un client"
          labelHidden
          type="search"
          icon={Search}
          placeholder="Nom, code, contact…"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          className="min-w-0 md:max-w-sm md:flex-1"
        />
        <SelectField label="Statut" labelHidden value={actif} onChange={(e) => setActif(e.target.value)} className="md:ml-auto md:w-48">
          <option value="true">Clients actifs</option>
          <option value="false">Clients désactivés</option>
          <option value="">Tous les clients</option>
        </SelectField>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <EtatListe
            requete={liste}
            chargement="Chargement…"
            unite={["client", "clients"]}
            icone={Store}
            vide={{ titre: "Aucun client", texte: "Ajoutez la première pharmacie cliente." }}
            filtresActifs={filtresActifs}
            onEffacerFiltres={() => {
              setRecherche("");
              setType("");
              setActif("true");
            }}
          >
            {(elements) => (
              <ul className="divide-y divide-line">
                {elements.map((c) => {
                  const actuel = c.id === ouvert?.id;
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => setChoisi(c.id)}
                        aria-current={actuel || undefined}
                        className={cn(
                          "relative flex w-full items-center gap-3 px-4 py-3 text-left transition-colors",
                          actuel ? "bg-accent-soft" : "hover:bg-surface-2",
                        )}
                      >
                        {actuel ? <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-accent" /> : null}
                        <Monogramme client={c} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-base font-semibold text-fg">{c.nom}</span>
                          <span className="block truncate text-sm text-fg-muted">
                            {typesClient[c.type].label} · {quartier(c.adresse)}
                          </span>
                        </span>
                        {c.actif ? null : <Badge tone="slate">Désactivé</Badge>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </EtatListe>
        </Card>

        {large ? <div className="sticky top-20">{ouvert ? fiche(ouvert) : null}</div> : null}
      </div>

      <Sheet
        open={!large && choisi !== null}
        onClose={() => setChoisi(null)}
        title="Fiche client"
        hideHeader
        width="max-w-xl"
        bodyClassName="p-0"
      >
        {!large && ouvert ? fiche(ouvert, () => setChoisi(null)) : null}
      </Sheet>

      <Sheet
        open={edition !== null}
        onClose={() => setEdition(null)}
        title={edition?.mode === "modification" ? edition.tiers.nom : "Ajouter un client"}
        description={edition?.mode === "modification" ? edition.tiers.code : "Le code est attribué à l’enregistrement."}
        bodyClassName="flex flex-col"
      >
        {edition ? (
          <FormulaireTiers
            key={edition.mode === "modification" ? edition.tiers.id : "creation"}
            genre={genres.client}
            edition={edition}
            onClose={() => setEdition(null)}
            onSaved={(texte) => {
              setEdition(null);
              confirmer(texte);
            }}
          />
        ) : null}
      </Sheet>
    </>
  );
}

/** « Rue des Jardins, Cocody, Abidjan » → « Cocody » : l'avant-dernier élément, sinon le dernier. */
function quartier(adresse: string): string {
  const parties = adresse
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  return (parties.length >= 2 ? parties[parties.length - 2] : parties[0]) ?? "—";
}

/** Initiales du nom propre, sans « Pharmacie du », « Clinique », « CHU de »… */
function sigle(nom: string): string {
  const propre = nom.replace(/^(Pharmacie|Clinique|Centre de santé|Centre|CHU|Hôpital)\s+((du|de la|des|de l’|de l'|de|d’|d')\s+)?/i, "");
  return initiales(propre || nom);
}

function Monogramme({ client, grand = false }: { client: Client; grand?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        `t-${typesClient[client.type].tone}`,
        "grid shrink-0 place-items-center font-bold text-tone-ink",
        grand ? "size-14 rounded-xl text-lg" : "size-10 rounded-lg text-[15px]",
        !client.actif && "opacity-50",
      )}
      style={{ background: "color-mix(in oklab, var(--t) 14%, var(--surface))" }}
    >
      {sigle(client.nom)}
    </span>
  );
}

/* ---------- Fiche du client ---------- */

interface FicheProps {
  client: Client;
  peutGerer: boolean;
  onModifier: () => void;
  onMessage: (ok: boolean, texte: string) => void;
  onFermer?: () => void;
}

function FicheClient({ client: c, peutGerer, onModifier, onMessage, onFermer }: FicheProps) {
  const moi = useMoi();
  const voitCommandes = peutOuvrir(moi.role, "/commandes");
  const commandes = useQuery({ ...commandesQuery({ client: c.id }), enabled: voitCommandes });
  const modifier = clients.useModifier();
  const liste = commandes.data?.results ?? [];
  const actives = liste.filter((x) => x.statut !== "ANNULEE");
  const montant = actives.reduce((t, x) => t + x.montant_total, 0);
  const enCours = actives.filter((x) => x.statut !== "LIVREE").length;
  const derniere = liste[0];

  function basculer() {
    modifier.mutate(
      { id: c.id, actif: !c.actif },
      {
        onSuccess: () => onMessage(true, c.actif ? `${c.nom} désactivé.` : `${c.nom} réactivé.`),
        onError: (e) => onMessage(false, e.message),
      },
    );
  }

  return (
    <Card className="overflow-hidden">
      <header className="flex flex-wrap items-start gap-4 border-b border-line px-6 py-5">
        <Monogramme client={c} grand />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={typesClient[c.type].tone}>{typesClient[c.type].label}</Badge>
            <Badge tone={c.actif ? "green" : "slate"} dot>
              {c.actif ? "Actif" : "Désactivé"}
            </Badge>
          </div>
          <h2 className="mt-1.5 text-xl font-bold tracking-tight text-fg">{c.nom}</h2>
          <p className="font-mono text-[15px] text-fg-subtle">{c.code}</p>
        </div>
        <div className="flex gap-2">
          {peutGerer ? (
            <>
              <Button size="sm" icon={c.actif ? Ban : RotateCcw} loading={modifier.isPending} onClick={basculer}>
                {c.actif ? "Désactiver" : "Réactiver"}
              </Button>
              <Button size="sm" icon={Pencil} onClick={onModifier}>
                Modifier
              </Button>
            </>
          ) : null}
          {onFermer ? (
            <Button size="sm" variant="ghost" onClick={onFermer}>
              Fermer
            </Button>
          ) : null}
        </div>
      </header>

      <dl className="grid gap-px bg-line sm:grid-cols-2">
        <Coordonnee icone={<UserRound />} terme="Personne à contacter">
          {c.contact || "—"}
        </Coordonnee>
        <Coordonnee icone={<Phone />} terme="Téléphone">
          {c.telephone ? (
            <a href={`tel:${c.telephone.replace(/\s/g, "")}`} className="hover:underline">
              {c.telephone}
            </a>
          ) : (
            "—"
          )}
        </Coordonnee>
        <Coordonnee icone={<Mail />} terme="Adresse e-mail">
          {c.email ? (
            <a href={`mailto:${c.email}`} className="break-all hover:underline">
              {c.email}
            </a>
          ) : (
            "—"
          )}
        </Coordonnee>
        <Coordonnee icone={<MapPin />} terme="Adresse de livraison">
          {c.adresse || "—"}
        </Coordonnee>
      </dl>

      {voitCommandes ? (
        <section aria-label="Activité du client" className="border-t border-line">
          {commandes.isPending ? (
            <div className="flex items-center gap-2 px-6 py-8 text-sm text-fg-muted">
              <Spinner />
              Chargement de l’activité…
            </div>
          ) : (
            <>
              <dl className="grid grid-cols-3 divide-x divide-line">
                <Chiffre terme="Commandes" valeur={formatNombre(actives.length)} detail={enCours ? `dont ${enCours} en cours` : "aucune en cours"} />
                <Chiffre terme="Montant commandé" valeur={formatFcfa(montant)} detail="hors annulations" />
                <Chiffre
                  terme="Dernière commande"
                  valeur={derniere ? (formatDateHeure(derniere.date_commande).split(",")[0] ?? "") : "—"}
                  detail={derniere ? derniere.numero : "aucune"}
                />
              </dl>
              <div className="border-t border-line px-6 py-4">
                <div className="mb-2 flex items-baseline justify-between">
                  <h3 className="text-base font-bold text-fg">Ses dernières commandes</h3>
                  <Link to="/commandes" className="text-[15px] font-semibold text-accent-ink hover:underline">
                    Ouvrir les commandes
                  </Link>
                </div>
                {liste.length === 0 ? (
                  <p className="py-3 text-[15px] text-fg-muted">Ce client n’a encore passé aucune commande.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {liste.slice(0, 6).map((x) => {
                      const s = statutCommande[x.statut];
                      return (
                        <li key={x.id} className="flex items-center gap-3 py-2.5 text-[15px]">
                          <span className="w-28 shrink-0 font-mono text-xs text-fg-subtle">{x.numero}</span>
                          <span className="hidden w-24 shrink-0 text-xs text-fg-muted sm:block">
                            {formatDateHeure(x.date_commande).split(",")[0]}
                          </span>
                          <Badge tone={s.tone} dot>
                            {s.label}
                          </Badge>
                          <span className="ml-auto font-semibold text-fg tabular-nums">{formatFcfa(x.montant_total)}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </>
          )}
        </section>
      ) : null}
    </Card>
  );
}

function Coordonnee({ icone, terme, children }: { icone: ReactNode; terme: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 bg-surface px-6 py-4">
      <span aria-hidden className="mt-0.5 text-fg-subtle [&>svg]:size-4 [&>svg]:stroke-[1.75]">
        {icone}
      </span>
      <div className="min-w-0">
        <dt className="text-sm text-fg-muted">{terme}</dt>
        <dd className="mt-0.5 text-sm text-fg">{children}</dd>
      </div>
    </div>
  );
}

function Chiffre({ terme, valeur, detail }: { terme: string; valeur: string; detail: string }) {
  return (
    <div className="px-6 py-4">
      <dt className="text-sm text-fg-muted">{terme}</dt>
      <dd className="mt-1 text-lg font-bold text-fg tabular-nums">{valeur}</dd>
      <dd className="truncate text-sm text-fg-muted">{detail}</dd>
    </div>
  );
}
