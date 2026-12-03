import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { BellRing, Check } from "lucide-react";
import { useState } from "react";
import { alertesQuery, useTraiterAlerte } from "@/api/qualite";
import type { Alerte, StatutAlerte, TypeAlerte } from "@/api/types";
import { useMoi } from "@/app/session";
import { PageHeader } from "@/components/layout/PageHeader";
import { Annonce, useAnnonce } from "@/components/liste/Annonce";
import { EtatListe } from "@/components/liste/EtatListe";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Pastilles } from "@/components/ui/Pastilles";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/Table";
import { niveauAlerteInfo, typeAlerteInfo } from "@/domain/alertes";
import { aLeDroit, peutOuvrir, type CheminEcran } from "@/domain/permissions";
import { formatDate, formatDateHeure } from "@/lib/format";
import { NumeroLot } from "@/features/stock/StockPage";

/** Où agir pour chaque type d'alerte. */
const suite: Record<TypeAlerte, { vers: CheminEcran; texte: string }> = {
  PEREMPTION_PROCHE: { vers: "/inventaires", texte: "Bloquer ou retirer le lot" },
  STOCK_MINIMAL: { vers: "/stock", texte: "Voir le stock" },
};

/**
 * Alertes de péremption (RG-03) et de stock minimal (RG-04). Elles sont
 * recalculées par le serveur ; « traiter » enregistre seulement qu'on les a vues.
 */
export function AlertesPage() {
  const moi = useMoi();
  const peutTraiter = aLeDroit(moi.role, "alertes.traiter");
  const voirTracabilite = peutOuvrir(moi.role, "/tracabilite");
  const [statut, setStatut] = useState<StatutAlerte>("ACTIVE");
  const [type, setType] = useState<TypeAlerte | "">("");
  const { annonce, confirmer, signaler, fermer } = useAnnonce();
  const liste = useQuery(alertesQuery({ statut, type: type || undefined }));
  const actives = useQuery(alertesQuery({ statut: "ACTIVE" })).data?.count;
  const traiter = useTraiterAlerte();
  const avecActions = peutTraiter && statut === "ACTIVE";

  function marquer(a: Alerte) {
    traiter.mutate(a.cle, {
      onSuccess: () => confirmer(`Alerte traitée : ${a.titre}.`),
      onError: (e) => signaler(e.message),
    });
  }

  return (
    <>
      <PageHeader
        title="Alertes"
        description="Lots proches de la péremption et produits sous leur stock minimum. Une alerte traitée revient si la situation s’aggrave."
      />
      <Annonce annonce={annonce} onClose={fermer} />

      <div className="mb-5 flex flex-col gap-3 xl:flex-row xl:items-center xl:gap-8">
        <Pastilles
          titre="Afficher"
          valeur={statut}
          onChange={setStatut}
          options={[
            { id: "ACTIVE", label: "À traiter", n: actives, attendu: true },
            { id: "TRAITEE", label: "Déjà traitées" },
          ]}
        />
        <Pastilles
          titre="Type"
          valeur={type}
          onChange={setType}
          options={[
            { id: "", label: "Tous" },
            ...(Object.keys(typeAlerteInfo) as TypeAlerte[]).map((t) => ({ id: t, label: typeAlerteInfo[t].label })),
          ]}
        />
      </div>

      <Card>
        <EtatListe
          requete={liste}
          chargement="Chargement des alertes…"
          unite={["alerte", "alertes"]}
          icone={BellRing}
          vide={
            statut === "ACTIVE"
              ? { titre: "Aucune alerte à traiter", texte: "Aucun lot n’approche de la péremption et aucun produit n’est sous son stock minimum." }
              : { titre: "Aucune alerte traitée", texte: "Les alertes marquées comme traitées apparaîtront ici." }
          }
          filtresActifs={Boolean(type)}
          onEffacerFiltres={() => setType("")}
        >
          {(alertes) => (
            <Table>
              <caption className="sr-only">Alertes</caption>
              <THead>
                <Tr>
                  <Th>Gravité</Th>
                  <Th>Alerte</Th>
                  <Th className="hidden md:table-cell">Lot</Th>
                  <Th className="hidden xl:table-cell">{statut === "ACTIVE" ? "Depuis le" : "Traitée le"}</Th>
                  <Th>
                    <span className="sr-only">Actions</span>
                  </Th>
                </Tr>
              </THead>
              <TBody>
                {alertes.map((a) => {
                  const lien = suite[a.type];
                  return (
                    <Tr key={a.cle}>
                      <Td>
                        <Badge tone={niveauAlerteInfo[a.niveau].tone} dot>
                          {niveauAlerteInfo[a.niveau].label}
                        </Badge>
                      </Td>
                      <Td>
                        <p className="font-semibold text-fg">{a.titre}</p>
                        <p className="text-sm text-fg-muted">
                          {typeAlerteInfo[a.type].label} · {a.detail}
                        </p>
                      </Td>
                      <Td className="hidden md:table-cell">
                        {a.lot && a.numero_lot ? (
                          voirTracabilite ? (
                            <Link to="/tracabilite" search={{ lot: a.lot }} className="underline-offset-4 hover:underline">
                              <NumeroLot>{a.numero_lot}</NumeroLot>
                            </Link>
                          ) : (
                            <NumeroLot>{a.numero_lot}</NumeroLot>
                          )
                        ) : (
                          <span className="text-fg-subtle">—</span>
                        )}
                      </Td>
                      <Td className="hidden whitespace-nowrap text-fg-muted xl:table-cell">
                        {statut === "ACTIVE" ? (
                          formatDate(a.date_alerte)
                        ) : (
                          <>
                            {a.date_traitement ? formatDateHeure(a.date_traitement) : "—"}
                            <p className="text-sm text-fg-subtle">{a.traitee_par_nom}</p>
                          </>
                        )}
                      </Td>
                      <Td className="text-right">
                        <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 min-[90rem]:flex-nowrap">
                          {peutOuvrir(moi.role, lien.vers) ? (
                            <Link to={lien.vers} className="font-semibold whitespace-nowrap text-accent-ink underline-offset-4 hover:underline">
                              {lien.texte}
                            </Link>
                          ) : null}
                          {avecActions ? (
                            <Button
                              size="sm"
                              icon={Check}
                              loading={traiter.isPending && traiter.variables === a.cle}
                              onClick={() => marquer(a)}
                            >
                              Marquer comme traitée
                            </Button>
                          ) : null}
                        </div>
                      </Td>
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
          )}
        </EtatListe>
      </Card>
    </>
  );
}
