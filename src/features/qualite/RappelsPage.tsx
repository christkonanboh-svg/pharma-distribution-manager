import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, Download, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { rappelsQuery, useNotifierClient } from "@/api/qualite";
import type { RappelLot, StatutRappel } from "@/api/types";
import { useMoi } from "@/app/session";
import { PageHeader } from "@/components/layout/PageHeader";
import { Annonce, useAnnonce } from "@/components/liste/Annonce";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pastilles } from "@/components/ui/Pastilles";
import { Spinner } from "@/components/ui/Spinner";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/Table";
import { statutNotificationInfo, statutRappelInfo } from "@/domain/alertes";
import { aLeDroit, peutOuvrir } from "@/domain/permissions";
import { formatDateHeure, formatNombre, pluriel } from "@/lib/format";
import { NumeroLot } from "@/features/stock/StockPage";

type Filtre = StatutRappel | "";

/**
 * Rappels de lots (F-26, F-27, RG-08). Le lot est retiré du stock dès le
 * déclenchement ; il reste à prévenir chaque client livré. Le rappel se clôt
 * quand le dernier client a été prévenu.
 */
export function RappelsPage() {
  const moi = useMoi();
  const liste = useQuery(rappelsQuery);
  const [filtre, setFiltre] = useState<Filtre>("EN_COURS");
  const { annonce, confirmer, signaler, fermer } = useAnnonce();
  const peutDeclencher = aLeDroit(moi.role, "rappels.declencher") && peutOuvrir(moi.role, "/tracabilite");

  const rappels = liste.data?.results ?? [];
  const compte = (s: StatutRappel) => (liste.data ? rappels.filter((r) => r.statut === s).length : undefined);
  const affiches = filtre ? rappels.filter((r) => r.statut === filtre) : rappels;

  return (
    <>
      <PageHeader
        title="Rappels de lots"
        description="Un lot rappelé est retiré du stock. Prévenez ensuite chaque client qui l’a reçu ; le rappel se termine quand tous sont prévenus."
        actions={
          peutDeclencher ? (
            <Link to="/tracabilite" className={buttonClasses("secondary")}>
              Rappeler un lot
            </Link>
          ) : null
        }
      />
      <Annonce annonce={annonce} onClose={fermer} />

      <div className="mb-5">
        <Pastilles
          titre="Afficher"
          valeur={filtre}
          onChange={setFiltre}
          options={[
            { id: "EN_COURS", label: "En cours", n: compte("EN_COURS"), attendu: true },
            { id: "CLOTURE", label: "Terminés", n: compte("CLOTURE"), attendu: true },
            { id: "", label: "Tous" },
          ]}
        />
      </div>

      {liste.isPending ? (
        <div className="flex items-center gap-2 py-10 text-fg-muted">
          <Spinner />
          Chargement des rappels…
        </div>
      ) : liste.isError ? (
        <Card>
          <CardBody className="text-fg-muted">{liste.error.message}</CardBody>
        </Card>
      ) : affiches.length === 0 ? (
        <Card>
          <EmptyState icon={ShieldAlert} title={filtre === "EN_COURS" ? "Aucun rappel en cours" : "Aucun rappel"}>
            Un rappel se lance depuis l’écran Traçabilité, sur la fiche du lot concerné.
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-5">
          {affiches.map((r) => (
            <CarteRappel key={r.id} rappel={r} onMessage={(ok, t) => (ok ? confirmer(t) : signaler(t))} />
          ))}
        </div>
      )}
    </>
  );
}

function CarteRappel({ rappel: r, onMessage }: { rappel: RappelLot; onMessage: (ok: boolean, texte: string) => void }) {
  const moi = useMoi();
  const peutNotifier = aLeDroit(moi.role, "rappels.notifier");
  const notifier = useNotifierClient();
  const prevenus = r.clients.filter((c) => c.statut === "NOTIFIE").length;
  const total = r.clients.length;
  const part = total > 0 ? Math.round((prevenus / total) * 100) : 100;

  return (
    <Card>
      <CardHeader
        title={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {r.produit_designation}
            <NumeroLot>{r.numero_lot}</NumeroLot>
            <Badge tone={statutRappelInfo[r.statut].tone} dot>
              {statutRappelInfo[r.statut].label}
            </Badge>
          </span>
        }
        description={`Raison : ${r.motif}`}
        actions={
          total > 0 ? (
            <Button size="sm" icon={Download} onClick={() => exporterCsv(r)}>
              Télécharger la liste (Excel)
            </Button>
          ) : null
        }
      />
      <CardBody className="grid gap-3 border-b border-line">
        <p className="text-fg-muted">
          Lancé le {formatDateHeure(r.date_rappel)} par {r.declenche_par_nom}. {formatNombre(r.quantite_retiree)} unités retirées du stock.
        </p>
        {total > 0 ? (
          <div className="grid gap-1.5">
            <p className="font-semibold text-fg">
              {pluriel(prevenus, "client prévenu", "clients prévenus")} sur {formatNombre(total)}
            </p>
            <div
              className="h-2.5 overflow-hidden rounded-full bg-surface-3"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={prevenus}
              aria-label="Clients prévenus"
            >
              <div className="transition-[width] duration-500 ease-out h-full rounded-full bg-accent" style={{ width: `${part}%` }} />
            </div>
          </div>
        ) : (
          <p className="text-fg">Aucun client n’avait reçu ce lot : personne à prévenir.</p>
        )}
      </CardBody>
      {total > 0 ? (
        <Table>
          <caption className="sr-only">Clients à prévenir pour le lot {r.numero_lot}</caption>
          <THead>
            <Tr>
              <Th>Client</Th>
              <Th className="hidden md:table-cell">Commande</Th>
              <Th numeric>Quantité reçue</Th>
              <Th>Statut</Th>
              {peutNotifier ? (
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              ) : null}
            </Tr>
          </THead>
          <TBody>
            {r.clients.map((c) => (
              <Tr key={c.id}>
                <Td>
                  <p className="font-semibold text-fg">{c.client_nom}</p>
                  <a href={`tel:${c.telephone.replaceAll(" ", "")}`} className="text-accent-ink underline-offset-4 hover:underline">
                    Appeler le {c.telephone}
                  </a>
                </Td>
                <Td className="hidden whitespace-nowrap text-fg-muted md:table-cell">{c.commande_numero}</Td>
                <Td numeric className="whitespace-nowrap">
                  {formatNombre(c.quantite)} unités
                </Td>
                <Td>
                  <Badge tone={statutNotificationInfo[c.statut].tone} dot>
                    {statutNotificationInfo[c.statut].label}
                  </Badge>
                  {c.date_notification ? (
                    <p className="mt-1 text-sm whitespace-nowrap text-fg-muted">le {formatDateHeure(c.date_notification)}</p>
                  ) : null}
                </Td>
                {peutNotifier ? (
                  <Td className="text-right whitespace-nowrap">
                    {c.statut === "A_CONTACTER" ? (
                      <Button
                        size="sm"
                        icon={Check}
                        loading={notifier.isPending && notifier.variables?.client === c.id}
                        onClick={() =>
                          notifier.mutate(
                            { rappel: r.id, client: c.id },
                            {
                              onSuccess: () => onMessage(true, `${c.client_nom} est noté comme prévenu pour le lot ${r.numero_lot}.`),
                              onError: (e) => onMessage(false, e.message),
                            },
                          )
                        }
                      >
                        Marquer comme prévenu
                      </Button>
                    ) : null}
                  </Td>
                ) : null}
              </Tr>
            ))}
          </TBody>
        </Table>
      ) : null}
    </Card>
  );
}

/** Liste des clients à prévenir, au format CSV d'Excel en français (séparateur « ; »). */
function exporterCsv(r: RappelLot) {
  const cellule = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const lignes = [
    ["Lot", "Produit", "Client", "Téléphone", "Commande", "Quantité", "Date de sortie", "Statut"],
    ...r.clients.map((c) => [
      r.numero_lot,
      r.produit_designation,
      c.client_nom,
      c.telephone,
      c.commande_numero,
      c.quantite,
      formatDateHeure(c.date_sortie),
      statutNotificationInfo[c.statut].label,
    ]),
  ];
  // Le BOM fait reconnaître l'UTF-8 (accents) par Excel.
  const contenu = "﻿" + lignes.map((l) => l.map(cellule).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([contenu], { type: "text/csv;charset=utf-8" }));
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = `rappel-${r.numero_lot}.csv`;
  lien.click();
  URL.revokeObjectURL(url);
}
