import { useQuery } from "@tanstack/react-query";
import { Check, Clock, MapPin, PackageCheck, Truck, Undo2, Warehouse } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ApiErreur } from "@/api/client";
import { commandesQuery, livraisonsQuery, livreursQuery, useCloturerLivraison, useExpedier } from "@/api/commandes";
import type { Commande, Livraison } from "@/api/types";
import { useMoi } from "@/app/session";
import { PageHeader } from "@/components/layout/PageHeader";
import { Annonce, useAnnonce } from "@/components/liste/Annonce";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { SelectField, TextField } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { statutLivraison } from "@/domain/commandes";
import { aLeDroit } from "@/domain/permissions";
import { cn } from "@/lib/cn";
import { formatDateHeure, formatNombre } from "@/lib/format";

type Cloture = { livraison: Livraison; issue: "livrer" | "retourner" };
type Message = (ok: boolean, texte: string) => void;

const heure = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });

/**
 * Livraisons (F-29 à F-31), lues comme un trajet : au quai, en route (une tournée par livreur),
 * puis clôturées (livrées ou retournées).
 */
export function LivraisonsPage() {
  const moi = useMoi();
  const estLivreur = moi.role === "LIVREUR";
  const peutConfirmer = aLeDroit(moi.role, "livraisons.confirmer");
  const [cloture, setCloture] = useState<Cloture | null>(null);
  const { annonce, confirmer, signaler, fermer } = useAnnonce();
  const livraisons = useQuery(livraisonsQuery({}));
  const message: Message = (ok, t) => (ok ? confirmer(t) : signaler(t));

  const toutes = livraisons.data?.results ?? [];
  const enRoute = toutes.filter((l) => l.statut === "EN_COURS" || l.statut === "EN_ATTENTE");
  const closes = toutes
    .filter((l) => l.statut === "LIVREE" || l.statut === "RETOURNEE")
    .sort((a, b) => (b.date_livraison ?? b.date_depart).localeCompare(a.date_livraison ?? a.date_depart));
  // Une tournée par livreur, dans l'ordre des départs.
  const tournees = [...enRoute]
    .sort((a, b) => a.date_depart.localeCompare(b.date_depart))
    .reduce<Map<string, Livraison[]>>((m, l) => m.set(l.livreur, [...(m.get(l.livreur) ?? []), l]), new Map());

  return (
    <>
      <PageHeader
        title={estLivreur ? "Mes tournées" : "Livraisons"}
        description={
          estLivreur
            ? "Les commandes qui vous sont confiées, dans l’ordre des arrêts."
            : "Suivez chaque commande depuis l’entrepôt jusqu’au client."
        }
      />
      <Annonce annonce={annonce} onClose={fermer} />

      {livraisons.isPending ? (
        <div className="flex items-center gap-2 py-10 text-sm text-fg-muted">
          <Spinner />
          Chargement des livraisons…
        </div>
      ) : (
        <div className={cn("grid items-start gap-6", estLivreur ? "xl:grid-cols-[minmax(0,1fr)_22rem]" : "xl:grid-cols-3")}>
          {estLivreur ? null : <AuQuai onMessage={message} />}

          <Colonne
            icone={<Truck />}
            titre={estLivreur ? "Mes arrêts" : "En route"}
            aide={estLivreur ? "Vos livraisons, dans l’ordre des départs." : "Commandes confiées à un livreur, regroupées par livreur."}
            compte={estLivreur ? enRoute.length : tournees.size}
            texte={estLivreur ? (enRoute.length > 1 ? "arrêts" : "arrêt") : tournees.size > 1 ? "tournées" : "tournée"}
          >
            {tournees.size === 0 ? (
              <Vide>Aucune livraison en cours.</Vide>
            ) : (
              [...tournees.values()].map((arrets) => (
                <Tournee
                  key={arrets[0]?.livreur}
                  arrets={arrets}
                  masquerLivreur={estLivreur}
                  peutConfirmer={peutConfirmer}
                  onCloturer={setCloture}
                />
              ))
            )}
          </Colonne>

          <Colonne icone={<Check />} titre="Terminées" aide="Commandes livrées au client ou revenues à l’entrepôt." compte={closes.length} texte={closes.length > 1 ? "livraisons" : "livraison"}>
            {closes.length === 0 ? (
              <Vide>Aucune livraison terminée pour le moment.</Vide>
            ) : (
              <Card>
                <ul className="divide-y divide-line">
                  {closes.slice(0, 10).map((l) => (
                    <LigneClose key={l.id} livraison={l} />
                  ))}
                </ul>
              </Card>
            )}
          </Colonne>
        </div>
      )}

      {cloture ? (
        <DialogueCloture
          key={cloture.livraison.id + cloture.issue}
          cloture={cloture}
          onClose={() => setCloture(null)}
          onDone={(texte) => {
            setCloture(null);
            confirmer(texte);
          }}
        />
      ) : null}
    </>
  );
}

/* ---------- Colonnes ---------- */

interface ColonneProps {
  icone: ReactNode;
  titre: string;
  aide: string;
  compte: number;
  texte: string;
  children: ReactNode;
}

function Colonne({ icone, titre, aide, compte, texte, children }: ColonneProps) {
  return (
    <section aria-label={titre} className="grid min-w-0 gap-3">
      <header className="flex items-center gap-3 px-1">
        <span aria-hidden className="grid size-8 place-items-center rounded-lg bg-frame text-frame-fg [&>svg]:size-4 [&>svg]:stroke-[1.75]">
          {icone}
        </span>
        <h2 className="text-lg font-bold text-fg">{titre}</h2>
        <span className="ml-auto text-[15px] text-fg-muted">
          <span className="font-bold text-fg tabular-nums">{formatNombre(compte)}</span> {texte}
        </span>
      </header>
      <p className="-mt-1 px-1 text-fg-muted">{aide}</p>
      {children}
    </section>
  );
}

function Vide({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-line-strong px-4 py-8 text-center text-[15px] text-fg-muted">{children}</p>;
}

/* ---------- Au quai : commandes prêtes, en attente d'un livreur ---------- */

function AuQuai({ onMessage }: { onMessage: Message }) {
  const moi = useMoi();
  const peutExpedier = aLeDroit(moi.role, "livraisons.expedier");
  const pretes = useQuery(commandesQuery({ statut: "PRETE" }));
  const livreurs = useQuery({ ...livreursQuery, enabled: peutExpedier }).data ?? [];
  const commandes = pretes.data?.results ?? [];
  return (
    <Colonne icone={<Warehouse />} titre="Prêtes à partir" aide="Commandes préparées qui attendent un livreur." compte={commandes.length} texte={commandes.length > 1 ? "commandes" : "commande"}>
      {commandes.length === 0 ? (
        <Vide>Aucune commande prête pour le moment.</Vide>
      ) : (
        commandes.map((c) => <Colis key={c.id} commande={c} livreurs={livreurs} peutExpedier={peutExpedier} onMessage={onMessage} />)
      )}
    </Colonne>
  );
}

interface ColisProps {
  commande: Commande;
  livreurs: { id: string; nom: string }[];
  peutExpedier: boolean;
  onMessage: Message;
}

function Colis({ commande: c, livreurs, peutExpedier, onMessage }: ColisProps) {
  const [livreur, setLivreur] = useState("");
  const expedier = useExpedier();
  const reliquat = c.lignes.some((l) => l.quantite_servie < l.quantite_demandee);
  const unites = c.lignes.reduce((t, l) => t + l.quantite_servie, 0);
  return (
    <Card className="p-4">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-mono text-xs text-fg-subtle">{c.numero}</span>
        {reliquat ? <Badge tone="amber">Livraison partielle</Badge> : <Badge tone="teal">Commande complète</Badge>}
      </div>
      <p className="mt-1 text-sm font-semibold text-fg">{c.client_nom}</p>
      <p className="text-xs text-fg-muted">
        {c.lignes.length} produit{c.lignes.length > 1 ? "s" : ""} · {formatNombre(unites)} unités · préparée par {c.preparateur_nom ?? "—"}
      </p>
      {peutExpedier ? (
        // Liste et bouton empilés, en pleine largeur : la colonne est étroite, rien ne doit être écrasé.
        <div className="mt-3 grid gap-2.5 border-t border-line pt-3">
          <SelectField label="Livreur" value={livreur} onChange={(e) => setLivreur(e.target.value)}>
            <option value="" disabled>
              Choisir un livreur
            </option>
            {livreurs.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nom}
              </option>
            ))}
          </SelectField>
          <Button
            variant="primary"
            icon={PackageCheck}
            className="w-full"
            disabled={!livreur}
            loading={expedier.isPending}
            onClick={() =>
              expedier.mutate(
                { id: c.id, livreur },
                {
                  onSuccess: (l) => onMessage(true, `${l.commande_numero} remise à ${l.livreur_nom}.`),
                  onError: (e) => onMessage(false, e.message),
                },
              )
            }
          >
            Remettre au livreur
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

/* ---------- En route : la tournée d'un livreur, arrêt par arrêt ---------- */

interface TourneeProps {
  arrets: Livraison[];
  masquerLivreur: boolean;
  peutConfirmer: boolean;
  onCloturer: (c: Cloture) => void;
}

function Tournee({ arrets, masquerLivreur, peutConfirmer, onCloturer }: TourneeProps) {
  const premier = arrets[0];
  if (!premier) return null;
  return (
    <Card>
      {masquerLivreur ? null : (
        <header className="flex items-center gap-3 border-b border-line px-4 py-3">
          <Avatar name={premier.livreur_nom} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-fg">{premier.livreur_nom}</p>
            <p className="text-xs text-fg-subtle">
              Départ {heure.format(new Date(premier.date_depart))} · {arrets.length} arrêt{arrets.length > 1 ? "s" : ""}
            </p>
          </div>
        </header>
      )}
      <ol className="px-4 py-4">
        {/* L'entrepôt, point de départ de la tournée. */}
        <li className="relative flex gap-3 pb-4">
          <span aria-hidden className="absolute top-6 bottom-0 left-[11px] w-0.5 bg-accent/40" />
          <span className="relative z-10 grid size-6 shrink-0 place-items-center rounded-md bg-frame text-frame-fg">
            <Warehouse className="size-3.5" strokeWidth={2} aria-hidden />
          </span>
          <p className="pt-0.5 text-xs text-fg-subtle">Entrepôt DPCI · départ {formatDateHeure(premier.date_depart)}</p>
        </li>
        {arrets.map((l, n) => (
          <li key={l.id} className="relative flex gap-3 pb-5 last:pb-0">
            {n < arrets.length - 1 ? <span aria-hidden className="absolute top-6 bottom-0 left-[11px] w-0.5 bg-accent/40" /> : null}
            <span className="relative z-10 grid size-6 shrink-0 place-items-center rounded-full bg-accent text-xs font-bold text-accent-fg">
              {n + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-fg">{l.client_nom}</p>
              <p className="font-mono text-xs text-fg-subtle">{l.commande_numero}</p>
              <p className="flex items-start gap-1.5 text-xs text-fg-muted">
                <MapPin className="mt-0.5 size-3 shrink-0" strokeWidth={2} aria-hidden />
                {l.adresse}
              </p>
              {l.remarques ? <p className="mt-1 text-xs text-fg-muted italic">« {l.remarques} »</p> : null}
              {l.statut === "EN_ATTENTE" ? (
                <p className="mt-1 flex items-center gap-1 text-xs text-fg-subtle">
                  <Clock className="size-3" strokeWidth={2} aria-hidden />
                  En attente de départ
                </p>
              ) : null}
              {peutConfirmer && l.statut === "EN_COURS" ? (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <Button size="sm" variant="primary" icon={Check} onClick={() => onCloturer({ livraison: l, issue: "livrer" })}>
                    Livraison faite
                  </Button>
                  <Button size="sm" icon={Undo2} onClick={() => onCloturer({ livraison: l, issue: "retourner" })}>
                    Retour à l’entrepôt
                  </Button>
                </div>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

/* ---------- Clôturées ---------- */

function LigneClose({ livraison: l }: { livraison: Livraison }) {
  const s = statutLivraison[l.statut];
  const livree = l.statut === "LIVREE";
  return (
    <li className="flex gap-3 px-4 py-3">
      <span aria-hidden className={cn(`t-${s.tone}`, "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-tone text-white")}>
        {livree ? <Check className="size-3.5" strokeWidth={3} /> : <Undo2 className="size-3.5" strokeWidth={2.5} />}
      </span>
      <div className="min-w-0 flex-1 text-[15px]">
        <p className="truncate font-semibold text-fg">{l.client_nom}</p>
        <p className="text-xs text-fg-subtle">
          <span className="font-mono">{l.commande_numero}</span> · {l.livreur_nom}
        </p>
        <p className={cn(`t-${s.tone}`, "mt-0.5 text-xs text-tone-ink")}>
          {s.label}
          {l.date_livraison ? ` le ${formatDateHeure(l.date_livraison)}` : ""}
        </p>
        {l.remarques ? <p className="mt-0.5 text-xs text-fg-muted italic">« {l.remarques} »</p> : null}
      </div>
    </li>
  );
}

/* ---------- Confirmation ou retour ---------- */

function DialogueCloture({ cloture, onClose, onDone }: { cloture: Cloture; onClose: () => void; onDone: (texte: string) => void }) {
  const [remarques, setRemarques] = useState("");
  const [erreur, setErreur] = useState<string | undefined>();
  const cloturer = useCloturerLivraison();
  const { livraison: l, issue } = cloture;
  const retour = issue === "retourner";

  function valider() {
    if (retour && !remarques.trim()) {
      setErreur("Indiquez le motif du retour.");
      return;
    }
    cloturer.mutate(
      { id: l.id, issue, remarques: remarques.trim() },
      {
        onSuccess: () => onDone(retour ? `Retour de ${l.commande_numero} enregistré.` : `${l.commande_numero} livrée à ${l.client_nom}.`),
        onError: (e) => setErreur(e instanceof ApiErreur ? (e.champs.remarques ?? e.message) : e.message),
      },
    );
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={retour ? `Retour de ${l.commande_numero}` : `Confirmer la livraison de ${l.commande_numero}`}
      description={retour ? "La marchandise revient à l’entrepôt. La commande reste expédiée." : `Remise à ${l.client_nom}.`}
      footer={
        <>
          <Button onClick={onClose} disabled={cloturer.isPending}>
            Annuler
          </Button>
          <Button variant={retour ? "danger" : "primary"} loading={cloturer.isPending} onClick={valider}>
            {retour ? "Enregistrer le retour" : "Confirmer la livraison"}
          </Button>
        </>
      }
    >
      <TextField
        label={retour ? "Motif du retour" : "Remarques"}
        required={retour}
        autoComplete="off"
        hint={retour ? undefined : "Nom de la personne qui a reçu, facultatif."}
        value={remarques}
        error={erreur}
        onChange={(e) => {
          setRemarques(e.target.value);
          setErreur(undefined);
        }}
      />
    </Dialog>
  );
}
