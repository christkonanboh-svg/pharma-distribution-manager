import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { ArrowLeft, CircleAlert, ClipboardList, RotateCw, X } from "lucide-react";
import { useState } from "react";
import { mesCommandesQuery, suiviCommandeQuery, useAnnulerMaCommande } from "@/api/espaceClient";
import type { Commande, Livraison } from "@/api/types";
import { PageHeader } from "@/components/layout/PageHeader";
import { Annonce, useAnnonce } from "@/components/liste/Annonce";
import { EtatListe } from "@/components/liste/EtatListe";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/Table";
import { statutLivraison } from "@/domain/commandes";
import { statutCommande, type StatutCommande } from "@/domain/statuts";
import { SuiviCommande } from "@/components/commandes/Parcours";
import { formatDateHeure, formatFcfa, formatNombre, pluriel } from "@/lib/format";

/** Ce que le client doit comprendre de l'étape en cours. */
export const explication: Record<StatutCommande, string> = {
  BROUILLON: "Elle attend la validation de votre interlocuteur commercial. Vous pouvez encore l’annuler.",
  VALIDEE: "Elle est validée : les produits vous sont réservés et la préparation va commencer.",
  EN_PREPARATION: "Elle est en cours de préparation dans notre entrepôt.",
  PRETE: "Elle est prête et attend le départ du livreur.",
  EXPEDIEE: "Elle est en route vers vous avec le livreur.",
  LIVREE: "Elle vous a été livrée.",
  ANNULEE: "Cette commande a été annulée.",
};

const preparee = (s: StatutCommande) => s === "PRETE" || s === "EXPEDIEE" || s === "LIVREE";

/* ---------- Liste ---------- */

export function MesCommandesPage() {
  const requete = useQuery(mesCommandesQuery);
  return (
    <>
      <PageHeader
        title="Mes commandes"
        description="Toutes vos commandes, de la plus récente à la plus ancienne. Ouvrez-en une pour suivre son avancement."
        actions={
          <Link to="/espace-client/catalogue" className={buttonClasses("primary")}>
            Passer une commande
          </Link>
        }
      />
      <Card>
        <EtatListe
          requete={requete}
          chargement="Chargement de vos commandes…"
          unite={["commande", "commandes"]}
          icone={ClipboardList}
          vide={{
            titre: "Aucune commande",
            texte: "Vos commandes apparaîtront ici dès le premier envoi.",
            action: (
              <Link to="/espace-client/catalogue" className={buttonClasses("secondary")}>
                Parcourir le catalogue
              </Link>
            ),
          }}
          filtresActifs={false}
          onEffacerFiltres={() => {}}
        >
          {(commandes) => <TableauCommandes commandes={commandes} />}
        </EtatListe>
      </Card>
    </>
  );
}

/**
 * `compact` : tableau d'une carte étroite (accueil client, à côté de la fiche). Les colonnes secondaires
 * n'apparaissent que si la carte a la place de les afficher, pour que rien ne déborde.
 */
export function TableauCommandes({ commandes, compact = false }: { commandes: Commande[]; compact?: boolean }) {
  const colDate = compact ? "hidden md:table-cell lg:hidden min-[1150px]:table-cell" : "hidden sm:table-cell";
  const colProduits = compact ? "hidden min-[1366px]:table-cell" : "hidden md:table-cell";
  return (
    <Table>
      <THead>
        <tr>
          <Th>Commande</Th>
          <Th className={colDate}>Passée le</Th>
          <Th numeric className={colProduits}>
            Produits
          </Th>
          <Th numeric>Montant</Th>
          <Th>Statut</Th>
          <Th>
            <span className="sr-only">Actions</span>
          </Th>
        </tr>
      </THead>
      <TBody>
        {commandes.map((c) => (
          <Tr key={c.id}>
            <Td>
              <Link
                to="/espace-client/commandes/$id"
                params={{ id: c.id }}
                className="font-semibold whitespace-nowrap text-fg underline-offset-4 hover:underline"
              >
                {c.numero}
              </Link>
            </Td>
            <Td className={`whitespace-nowrap text-fg-muted ${colDate}`}>{formatDateHeure(c.date_commande)}</Td>
            <Td numeric className={`whitespace-nowrap ${colProduits}`}>
              {pluriel(c.lignes.length, "produit", "produits")}
            </Td>
            <Td numeric className="whitespace-nowrap">
              {formatFcfa(c.montant_total)}
            </Td>
            <Td>
              <Badge tone={statutCommande[c.statut].tone} dot>
                {statutCommande[c.statut].label}
              </Badge>
            </Td>
            <Td className="text-right">
              <Link
                to="/espace-client/commandes/$id"
                params={{ id: c.id }}
                className={buttonClasses("secondary", "sm", "whitespace-nowrap")}
              >
                Voir le détail
              </Link>
            </Td>
          </Tr>
        ))}
      </TBody>
    </Table>
  );
}

/* ---------- Détail ---------- */

function Champ({ terme, children }: { terme: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-sm text-fg-muted">{terme}</dt>
      <dd className="text-fg">{children}</dd>
    </>
  );
}

function CarteLivraison({ livraison }: { livraison: Livraison }) {
  const s = statutLivraison[livraison.statut];
  return (
    <Card>
      <CardHeader
        title="Livraison"
        actions={
          <Badge tone={s.tone} dot>
            {s.label}
          </Badge>
        }
      />
      <CardBody>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5">
          <Champ terme="Livreur">{livraison.livreur_nom}</Champ>
          <Champ terme="Départ">{formatDateHeure(livraison.date_depart)}</Champ>
          <Champ terme="Livrée le">{livraison.date_livraison ? formatDateHeure(livraison.date_livraison) : "Pas encore"}</Champ>
          <Champ terme="Adresse">{livraison.adresse}</Champ>
          {livraison.remarques ? <Champ terme="Remarques">{livraison.remarques}</Champ> : null}
        </dl>
      </CardBody>
    </Card>
  );
}

export function CommandeClientPage() {
  const { id = "" } = useParams({ strict: false });
  const requete = useQuery(suiviCommandeQuery(id));
  const annuler = useAnnulerMaCommande();
  const { annonce, confirmer, signaler, fermer } = useAnnonce();
  const [aConfirmer, setAConfirmer] = useState(false);

  const retour = (
    <Link to="/espace-client/commandes" className={buttonClasses("ghost", "sm", "-ml-2.5 mb-3")}>
      <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden />
      Retour à mes commandes
    </Link>
  );

  if (requete.isPending) {
    return (
      <div className="flex items-center justify-center gap-2.5 py-16 text-fg-muted">
        <Spinner />
        Chargement de la commande…
      </div>
    );
  }
  if (requete.isError) {
    return (
      <>
        {retour}
        <Card>
          <EmptyState
            icon={CircleAlert}
            title="Commande introuvable"
            action={
              <Button icon={RotateCw} onClick={() => void requete.refetch()}>
                Réessayer
              </Button>
            }
          >
            {requete.error.message}
          </EmptyState>
        </Card>
      </>
    );
  }

  const { commande, livraison } = requete.data;
  const servie = preparee(commande.statut);
  const totalServi = commande.lignes.reduce((t, l) => t + l.quantite_servie * l.prix_unitaire, 0);

  function confirmerAnnulation() {
    annuler.mutate(commande.id, {
      onSuccess: () => {
        setAConfirmer(false);
        confirmer(`La commande ${commande.numero} est annulée.`);
      },
      onError: (e) => {
        setAConfirmer(false);
        signaler(e.message);
      },
    });
  }

  return (
    <>
      {retour}
      <PageHeader
        title={`Commande ${commande.numero}`}
        description={`Passée le ${formatDateHeure(commande.date_commande)}`}
        actions={
          commande.statut === "BROUILLON" ? (
            <Button variant="secondary" icon={X} onClick={() => setAConfirmer(true)}>
              Annuler la commande
            </Button>
          ) : null
        }
      />
      <Annonce annonce={annonce} onClose={fermer} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          <Card>
            <CardHeader title="Où en est votre commande" description={explication[commande.statut]} />
            <CardBody>
              <SuiviCommande commande={commande} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Produits commandés"
              description={
                servie ? "« Préparée » indique ce qui vous est livré. Le total ne compte que les quantités préparées." : undefined
              }
            />
            <Table>
              <THead>
                <tr>
                  <Th>Produit</Th>
                  <Th numeric>Commandée</Th>
                  {servie ? <Th numeric>Préparée</Th> : null}
                  <Th numeric>Prix unitaire</Th>
                  <Th numeric>Montant</Th>
                </tr>
              </THead>
              <TBody>
                {commande.lignes.map((l) => {
                  const reliquat = servie ? l.quantite_demandee - l.quantite_servie : 0;
                  const quantite = servie ? l.quantite_servie : l.quantite_demandee;
                  return (
                    <Tr key={l.id}>
                      <Td>
                        <div className="font-semibold text-fg">{l.produit_designation}</div>
                        <div className="font-mono text-sm text-fg-muted">{l.produit_code}</div>
                      </Td>
                      <Td numeric>{formatNombre(l.quantite_demandee)}</Td>
                      {servie ? (
                        <Td numeric>
                          <div>{formatNombre(l.quantite_servie)}</div>
                          {reliquat > 0 ? (
                            <div className="t-amber text-sm whitespace-nowrap text-tone-ink">{formatNombre(reliquat)} manquant{reliquat > 1 ? "s" : ""}</div>
                          ) : null}
                        </Td>
                      ) : null}
                      <Td numeric className="whitespace-nowrap">
                        {formatFcfa(l.prix_unitaire)}
                      </Td>
                      <Td numeric className="whitespace-nowrap">
                        {formatFcfa(quantite * l.prix_unitaire)}
                      </Td>
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
            <div className="flex items-baseline justify-between border-t border-line px-5 py-3">
              <span className="text-fg-muted">{servie ? "Total des produits préparés" : "Total"}</span>
              <span className="text-lg font-semibold text-fg tabular-nums">
                {formatFcfa(servie ? totalServi : commande.montant_total)}
              </span>
            </div>
          </Card>
        </div>

        <div className="grid grid-cols-1 content-start gap-6">
          {livraison ? <CarteLivraison livraison={livraison} /> : null}
          <Card>
            <CardHeader title="Détails" />
            <CardBody>
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5">
                <Champ terme="Saisie par">{commande.cree_par_nom}</Champ>
                <Champ terme="Validée le">{commande.date_validation ? formatDateHeure(commande.date_validation) : "Pas encore"}</Champ>
                <Champ terme="Votre message">{commande.remarques || "Aucun"}</Champ>
              </dl>
            </CardBody>
          </Card>
        </div>
      </div>

      <Dialog
        open={aConfirmer}
        onClose={() => setAConfirmer(false)}
        size="sm"
        title={`Annuler la commande ${commande.numero} ?`}
        description="Elle n’a pas encore été validée, rien n’a été réservé. Une commande annulée ne peut pas être reprise."
        footer={
          <>
            <Button variant="ghost" onClick={() => setAConfirmer(false)}>
              Garder la commande
            </Button>
            <Button variant="danger" loading={annuler.isPending} onClick={confirmerAnnulation}>
              Annuler la commande
            </Button>
          </>
        }
      />
    </>
  );
}
