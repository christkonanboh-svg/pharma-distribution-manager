import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeft, PackageSearch, Search, ShieldAlert, Users } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ApiErreur } from "@/api/client";
import { lotsQuery } from "@/api/ressources";
import { ficheLotQuery, useDeclencherRappel } from "@/api/qualite";
import type { FicheTracabilite } from "@/api/types";
import { useMoi } from "@/app/session";
import { PageHeader } from "@/components/layout/PageHeader";
import { Annonce, useAnnonce } from "@/components/liste/Annonce";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { TextField } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/Table";
import { statutNotificationInfo } from "@/domain/alertes";
import { aLeDroit, peutOuvrir } from "@/domain/permissions";
import { statutCommande, statutLot } from "@/domain/statuts";
import { formatDate, formatDateHeure, formatNombre, pluriel, sansAccents } from "@/lib/format";
import { ListeMouvements, NumeroLot, Peremption } from "@/features/stock/StockPage";

const LIMITE = 40;

/**
 * Traçabilité d'un lot (F-23 à F-25) : de la réception aux clients livrés.
 * C'est aussi d'ici que le pharmacien déclenche un rappel (RG-08).
 */
export function TracabilitePage() {
  const recherche = useSearch({ strict: false }) as { lot?: string };
  const navigate = useNavigate();
  const lotId = recherche.lot ?? "";
  const fiche = useQuery({ ...ficheLotQuery(lotId), enabled: Boolean(lotId) });
  const { annonce, confirmer, fermer } = useAnnonce();

  const ouvrir = (id?: string) => void navigate({ to: "/tracabilite", search: { lot: id } });

  return (
    <>
      <PageHeader
        title="Traçabilité"
        description="Retrouvez d’où vient un lot, ce qu’il est devenu et quels clients l’ont reçu."
      />
      <Annonce annonce={annonce} onClose={fermer} />

      {!lotId ? (
        <ChoixLot onChoisir={ouvrir} />
      ) : (
        <div className="grid gap-5">
          <div>
            <Button variant="ghost" icon={ArrowLeft} onClick={() => ouvrir(undefined)}>
              Choisir un autre lot
            </Button>
          </div>
          {fiche.isPending ? (
            <div className="flex items-center gap-2 py-10 text-fg-muted">
              <Spinner />
              Chargement du lot…
            </div>
          ) : fiche.isError ? (
            <Card>
              <CardBody className="text-fg-muted">{fiche.error.message}</CardBody>
            </Card>
          ) : (
            <Fiche fiche={fiche.data} onRappel={confirmer} />
          )}
        </div>
      )}
    </>
  );
}

/** Recherche du lot par son numéro (imprimé sur la boîte) ou par le nom du produit. */
function ChoixLot({ onChoisir }: { onChoisir: (id: string) => void }) {
  const lots = useQuery(lotsQuery({}));
  const [texte, setTexte] = useState("");
  const cle = sansAccents(texte.trim().toLowerCase());
  const tous = [...(lots.data?.results ?? [])].sort((a, b) => a.numero_lot.localeCompare(b.numero_lot));
  const trouves = cle
    ? tous.filter((l) => sansAccents(`${l.numero_lot} ${l.produit_designation}`.toLowerCase()).includes(cle))
    : tous;

  return (
    <Card>
      <CardHeader title="Quel lot cherchez-vous ?" description="Le numéro de lot est imprimé sur la boîte, près de la date de péremption." />
      <CardBody className="pb-4">
        <TextField
          label="Numéro de lot ou nom du produit"
          icon={Search}
          value={texte}
          onChange={(e) => setTexte(e.target.value)}
          placeholder="Ex. IBU400 ou Ibuprofène"
          className="sm:max-w-lg"
          autoFocus
        />
      </CardBody>
      {lots.isPending ? (
        <div className="flex items-center gap-2 px-5 py-8 text-fg-muted">
          <Spinner />
          Chargement des lots…
        </div>
      ) : lots.isError ? (
        <CardBody className="text-fg-muted">{lots.error.message}</CardBody>
      ) : trouves.length === 0 ? (
        <EmptyState icon={PackageSearch} title="Aucun lot trouvé">
          Vérifiez le numéro sur la boîte, ou cherchez par le nom du produit.
        </EmptyState>
      ) : (
        <>
          <Table>
            <caption className="sr-only">Lots trouvés</caption>
            <THead>
              <Tr>
                <Th>Produit</Th>
                <Th>Lot</Th>
                <Th className="hidden xl:table-cell">Péremption</Th>
                <Th className="hidden sm:table-cell">Statut</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </Tr>
            </THead>
            <TBody>
              {trouves.slice(0, LIMITE).map((l) => (
                <Tr key={l.id}>
                  <Td className="font-semibold text-fg">{l.produit_designation}</Td>
                  <Td>
                    <NumeroLot>{l.numero_lot}</NumeroLot>
                  </Td>
                  <Td className="hidden xl:table-cell">
                    <Peremption date={l.date_peremption} />
                  </Td>
                  <Td className="hidden sm:table-cell">
                    <Badge tone={statutLot[l.statut].tone}>{statutLot[l.statut].label}</Badge>
                  </Td>
                  <Td className="text-right">
                    <Button size="sm" className="whitespace-nowrap" onClick={() => onChoisir(l.id)}>
                      Voir le parcours
                    </Button>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
          {trouves.length > LIMITE ? (
            <p className="border-t border-line px-5 py-3 text-sm text-fg-muted">
              {formatNombre(LIMITE)} premiers lots affichés sur {formatNombre(trouves.length)}. Précisez la recherche pour trouver le vôtre.
            </p>
          ) : null}
        </>
      )}
    </Card>
  );
}

function Chiffre({ valeur, libelle }: { valeur: string; libelle: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface-2 px-4 py-3">
      <p className="text-2xl font-semibold text-fg tabular-nums">{valeur}</p>
      <p className="text-sm text-fg-muted">{libelle}</p>
    </div>
  );
}

function Fiche({ fiche, onRappel }: { fiche: FicheTracabilite; onRappel: (texte: string) => void }) {
  const moi = useMoi();
  const [dialogue, setDialogue] = useState(false);
  const { lot, rappel, clients, mouvements } = fiche;
  const peutRappeler = aLeDroit(moi.role, "rappels.declencher") && !rappel && lot.statut !== "RETIRE";
  const prevenus = rappel ? rappel.clients.filter((c) => c.statut === "NOTIFIE").length : 0;
  const nbClients = new Set(clients.map((c) => c.client)).size;

  const infos: [string, ReactNode][] = [
    ["Code produit", lot.produit_code],
    ["Fournisseur", lot.fournisseur_nom],
    ["Fabriqué le", lot.date_fabrication ? formatDate(lot.date_fabrication) : "Non renseigné"],
    ["Reçu le", formatDateHeure(lot.date_reception)],
    ["Péremption", <Peremption date={lot.date_peremption} />],
    ["Emplacement", lot.emplacement || "Non renseigné"],
  ];

  return (
    <>
      {rappel ? (
        <div className="t-rose tone-soft flex items-start gap-3 rounded-lg border px-4 py-3 text-tone-ink">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-tone" strokeWidth={1.75} aria-hidden />
          <div>
            <p className="font-semibold">
              Lot rappelé le {formatDateHeure(rappel.date_rappel)} par {rappel.declenche_par_nom}.
            </p>
            <p>
              Motif : {rappel.motif}. {pluriel(prevenus, "client prévenu", "clients prévenus")} sur {formatNombre(rappel.clients.length)}.
              {peutOuvrir(moi.role, "/rappels") ? (
                <>
                  {" "}
                  <Link to="/rappels" className="font-semibold underline underline-offset-4">
                    Suivre le rappel
                  </Link>
                </>
              ) : null}
            </p>
          </div>
        </div>
      ) : null}

      <Card>
        <CardHeader
          title={
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {lot.produit_designation}
              <NumeroLot>{lot.numero_lot}</NumeroLot>
              <Badge tone={statutLot[lot.statut].tone}>{statutLot[lot.statut].label}</Badge>
            </span>
          }
          actions={
            peutRappeler ? (
              <Button variant="danger" icon={ShieldAlert} onClick={() => setDialogue(true)}>
                Rappeler le lot
              </Button>
            ) : null
          }
        />
        <CardBody className="grid gap-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <Chiffre valeur={formatNombre(lot.quantite_recue)} libelle="unités reçues" />
            <Chiffre valeur={formatNombre(lot.quantite_disponible)} libelle="unités encore en stock" />
            <Chiffre valeur={formatNombre(nbClients)} libelle={nbClients > 1 ? "clients livrés" : "client livré"} />
          </div>
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
            {infos.map(([terme, valeur]) => (
              <div key={terme}>
                <dt className="text-sm text-fg-muted">{terme}</dt>
                <dd className="text-fg">{valeur}</dd>
              </div>
            ))}
          </dl>
        </CardBody>
      </Card>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader
            title="Clients qui ont reçu ce lot"
            description={
              clients.length > 0
                ? `${pluriel(clients.length, "commande servie", "commandes servies")} avec ce lot.`
                : undefined
            }
          />
          {clients.length === 0 ? (
            <EmptyState icon={Users} title="Aucun client livré">
              Ce lot n’a encore servi aucune commande.
            </EmptyState>
          ) : (
            <Table>
              <caption className="sr-only">Clients qui ont reçu ce lot</caption>
              <THead>
                <Tr>
                  <Th>Client</Th>
                  <Th>Commande</Th>
                  <Th numeric>Quantité</Th>
                  <Th className="hidden md:table-cell">Sortie</Th>
                  {rappel ? <Th>Rappel</Th> : null}
                </Tr>
              </THead>
              <TBody>
                {clients.map((c) => {
                  const notification = rappel?.clients.find((r) => r.commande === c.commande);
                  return (
                    <Tr key={c.commande}>
                      <Td>
                        <p className="font-semibold text-fg">{c.client_nom}</p>
                        <a href={`tel:${c.telephone.replaceAll(" ", "")}`} className="text-sm text-fg-muted underline-offset-4 hover:underline">
                          {c.telephone}
                        </a>
                      </Td>
                      <Td className="whitespace-nowrap">
                        <p className="text-fg">{c.commande_numero}</p>
                        <p className="text-sm text-fg-muted">{statutCommande[c.commande_statut].label}</p>
                      </Td>
                      <Td numeric className="whitespace-nowrap">
                        {formatNombre(c.quantite)} unités
                      </Td>
                      <Td className="hidden whitespace-nowrap text-fg-muted md:table-cell">{formatDateHeure(c.date_sortie)}</Td>
                      {rappel ? (
                        <Td>
                          {notification ? (
                            <Badge tone={statutNotificationInfo[notification.statut].tone} dot>
                              {statutNotificationInfo[notification.statut].label}
                            </Badge>
                          ) : (
                            <span className="text-fg-muted">Non concerné</span>
                          )}
                        </Td>
                      ) : null}
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader title="Historique du lot" description="Chaque entrée et chaque sortie, dans l’ordre. Rien n’est jamais effacé." />
          <CardBody>
            <ListeMouvements mouvements={mouvements} />
          </CardBody>
        </Card>
      </div>

      {dialogue ? (
        <DialogueRappel
          fiche={fiche}
          onClose={() => setDialogue(false)}
          onDone={(texte) => {
            setDialogue(false);
            onRappel(texte);
          }}
        />
      ) : null}
    </>
  );
}

function DialogueRappel({
  fiche,
  onClose,
  onDone,
}: {
  fiche: FicheTracabilite;
  onClose: () => void;
  onDone: (texte: string) => void;
}) {
  const [motif, setMotif] = useState("");
  const [erreur, setErreur] = useState<string | undefined>();
  const declencher = useDeclencherRappel();
  const { lot, clients } = fiche;

  function valider() {
    if (motif.trim().length < 5) {
      setErreur("Écrivez la raison du rappel, en quelques mots.");
      return;
    }
    declencher.mutate(
      { lot: lot.id, motif: motif.trim() },
      {
        onSuccess: (r) =>
          onDone(
            `Lot ${r.numero_lot} retiré du stock. ${pluriel(r.clients.length, "client est", "clients sont")} à prévenir depuis l’écran Rappels.`,
          ),
        onError: (e) => setErreur(e instanceof ApiErreur ? (e.champs.motif ?? e.message) : e.message),
      },
    );
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={`Rappeler le lot ${lot.numero_lot} ?`}
      description={`Les ${formatNombre(lot.quantite_disponible)} unités encore en stock seront retirées tout de suite. ${
        clients.length > 0
          ? `${pluriel(clients.length, "client déjà livré sera", "clients déjà livrés seront")} à prévenir.`
          : "Aucun client n’a encore reçu ce lot."
      }`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={declencher.isPending}>
            Annuler
          </Button>
          <Button variant="danger" loading={declencher.isPending} onClick={valider}>
            Retirer et rappeler le lot
          </Button>
        </>
      }
    >
      <TextField
        label="Raison du rappel"
        required
        value={motif}
        error={erreur}
        onChange={(e) => {
          setMotif(e.target.value);
          setErreur(undefined);
        }}
        placeholder="Ex. : défaut d’emballage signalé par le fournisseur"
      />
    </Dialog>
  );
}
