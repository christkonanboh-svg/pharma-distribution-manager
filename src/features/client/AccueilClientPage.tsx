import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ClipboardList } from "lucide-react";
import type { ReactNode } from "react";
import { espaceClientQuery, mesCommandesQuery } from "@/api/espaceClient";
import { PageHeader } from "@/components/layout/PageHeader";
import { buttonClasses } from "@/components/ui/Button";
import { Camembert, type Part } from "@/components/ui/Camembert";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { SuiviCommande } from "@/components/commandes/Parcours";
import { statutCommande, type StatutCommande } from "@/domain/statuts";
import { formatDateHeure, formatFcfa, formatNombre } from "@/lib/format";
import { explication, TableauCommandes } from "./CommandesClientPages";

function Chiffre({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-5 py-4 shadow-card">
      <p className="text-fg-muted">{libelle}</p>
      <p className="mt-1 text-2xl font-semibold text-fg tabular-nums">{valeur}</p>
    </div>
  );
}

function Champ({ terme, children }: { terme: string; children: ReactNode }) {
  return (
    <>
      <dt className="mt-3 text-sm text-fg-muted first:mt-0">{terme}</dt>
      <dd className="min-w-0 text-fg [overflow-wrap:anywhere]">{children}</dd>
    </>
  );
}

export function AccueilClientPage() {
  const fiche = useQuery(espaceClientQuery);
  const commandes = useQuery(mesCommandesQuery);

  if (fiche.isPending || commandes.isPending) {
    return (
      <div className="flex items-center justify-center gap-2.5 py-16 text-fg-muted">
        <Spinner />
        Chargement de votre espace…
      </div>
    );
  }

  const liste = commandes.data?.results ?? [];
  const enCours = liste.filter((c) => c.statut !== "LIVREE" && c.statut !== "ANNULEE");
  const livrees = liste.filter((c) => c.statut === "LIVREE");
  const montant = liste.filter((c) => c.statut !== "ANNULEE").reduce((t, c) => t + c.montant_total, 0);
  // La plus récente des commandes en cours (la liste arrive triée de la plus récente à la plus ancienne).
  const courante = enCours[0];
  const statuts: StatutCommande[] = ["BROUILLON", "VALIDEE", "EN_PREPARATION", "PRETE", "EXPEDIEE", "LIVREE"];
  const parts: Part[] = statuts.map((s) => ({
    cle: s,
    libelle: statutCommande[s].label,
    valeur: liste.filter((c) => c.statut === s).length,
    tone: statutCommande[s].tone,
    vers: "/espace-client/commandes",
  }));
  const client = fiche.data?.client;
  const interlocuteur = fiche.data?.interlocuteur;

  return (
    <>
      <PageHeader
        title={client?.nom ?? "Espace client"}
        description={client ? `Votre espace de commande. Compte client ${client.code}.` : undefined}
        actions={
          <Link to="/espace-client/catalogue" className={buttonClasses("primary")}>
            Passer une commande
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          {courante ? (
            <Card>
              <CardHeader
                title={`Votre commande en cours : ${courante.numero}`}
                description={`Passée le ${formatDateHeure(courante.date_commande)}, ${formatFcfa(courante.montant_total)}. ${explication[courante.statut]}`}
                actions={
                  <Link
                    to="/espace-client/commandes/$id"
                    params={{ id: courante.id }}
                    className={buttonClasses("secondary", "sm")}
                  >
                    Voir le détail
                    <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden />
                  </Link>
                }
              />
              <CardBody>
                <SuiviCommande commande={courante} />
              </CardBody>
            </Card>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Chiffre libelle="Commandes en cours" valeur={formatNombre(enCours.length)} />
            <Chiffre libelle="Commandes livrées" valeur={formatNombre(livrees.length)} />
            <Chiffre libelle="Montant commandé" valeur={formatFcfa(montant)} />
          </div>

          {liste.length ? (
            <Card>
              <CardHeader title="Vos commandes par statut" description="Survolez une part pour voir le détail." />
              <CardBody>
                <Camembert parts={parts} unite="commandes" titre="Vos commandes par statut" />
              </CardBody>
            </Card>
          ) : null}

          <Card>
            <CardHeader
              title="Vos dernières commandes"
              actions={
                liste.length ? (
                  <Link to="/espace-client/commandes" className={buttonClasses("ghost", "sm")}>
                    Voir toutes mes commandes
                  </Link>
                ) : null
              }
            />
            {liste.length ? (
              <TableauCommandes commandes={liste.slice(0, 5)} compact />
            ) : (
              <EmptyState icon={ClipboardList} title="Aucune commande">
                Pour commander, ouvrez le catalogue avec « Passer une commande ».
              </EmptyState>
            )}
          </Card>
        </div>

        <div className="grid grid-cols-1 content-start gap-6">
          {client ? (
            <Card>
              <CardHeader title="Votre fiche" />
              <CardBody>
                <dl className="grid">
                  <Champ terme="Contact">{client.contact || "Non renseigné"}</Champ>
                  <Champ terme="Téléphone">{client.telephone || "Non renseigné"}</Champ>
                  <Champ terme="E-mail">{client.email || "Non renseigné"}</Champ>
                  <Champ terme="Adresse de livraison">{client.adresse || "Non renseignée"}</Champ>
                </dl>
              </CardBody>
            </Card>
          ) : null}
          <Card>
            <CardHeader title="Votre interlocuteur" />
            <CardBody>
              {interlocuteur ? (
                <>
                  <p className="font-semibold text-fg">{interlocuteur.nom}</p>
                  <a href={`mailto:${interlocuteur.email}`} className="text-accent-ink underline-offset-4 hover:underline">
                    {interlocuteur.email}
                  </a>
                  <p className="mt-2 text-sm text-fg-muted">Valide vos commandes et répond à vos questions sur les produits et les livraisons.</p>
                </>
              ) : (
                <p className="text-fg-muted">Aucun interlocuteur attribué pour le moment.</p>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
