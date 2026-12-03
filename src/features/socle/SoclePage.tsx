import { Check, Printer, Search, ShieldAlert } from "lucide-react";
import { useState, type ReactNode } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Dialog, Sheet } from "@/components/ui/Dialog";
import { SelectField, TextField } from "@/components/ui/Field";
import { Pastilles } from "@/components/ui/Pastilles";
import { Switch } from "@/components/ui/Switch";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/Table";
import { niveauAlerteInfo, typeAlerteInfo } from "@/domain/alertes";
import { etatPeremption, statutCommande, statutLot, type StatutLot } from "@/domain/statuts";
import { formatDate, formatNombre } from "@/lib/format";

const SEUIL_PEREMPTION = 90;

interface LotDemo {
  lot: string;
  produit: string;
  forme: string;
  emplacement: string;
  peremption: string;
  quantite: number;
  statut: StatutLot;
}

const lots: LotDemo[] = [
  { lot: "PAR500-2611A", produit: "Paracétamol 500 mg", forme: "Boîte de 16 comprimés", emplacement: "Allée A / Casier 04", peremption: "2026-11-18", quantite: 240, statut: "PERIME" },
  { lot: "AMO500-2701C", produit: "Amoxicilline 500 mg", forme: "Boîte de 12 gélules", emplacement: "Allée B / Casier 11", peremption: "2027-01-10", quantite: 1180, statut: "DISPONIBLE" },
  { lot: "IBU400-2708B", produit: "Ibuprofène 400 mg", forme: "Boîte de 20 comprimés", emplacement: "Allée A / Casier 12", peremption: "2027-08-14", quantite: 3420, statut: "DISPONIBLE" },
  { lot: "SER09-2803A", produit: "Sérum physiologique 0,9 %", forme: "Flacon de 500 ml", emplacement: "Allée C / Casier 02", peremption: "2028-03-01", quantite: 860, statut: "QUARANTAINE" },
];

/** Règles appliquées sur tous les écrans, avec un exemple tiré de l’application. */
const regles: { regle: string; exemple: string }[] = [
  { regle: "Le bouton dit ce qu’il fait, avec un verbe.", exemple: "« Valider la commande », pas « OK »." },
  { regle: "Une couleur est toujours accompagnée d’un mot.", exemple: "Étiquette verte « Disponible », jamais une pastille seule." },
  { regle: "Les nombres portent leur unité.", exemple: "« 240 unités », « 12 jours restants »." },
  { regle: "Les emplacements s’écrivent en toutes lettres.", exemple: "« Allée A / Casier 12 »." },
  { regle: "Un seul bouton plein par zone : l’action principale.", exemple: "« Enregistrer la réception » ; « Annuler » reste discret." },
  { regle: "Une liste vide explique pourquoi.", exemple: "« Aucune alerte à traiter : aucun lot n’approche de la péremption. »" },
];

type Filtre = "tous" | "surveiller" | "bloques";

const aSurveiller = (l: LotDemo) => etatPeremption(l.peremption, SEUIL_PEREMPTION).label === "À surveiller";

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <CardBody>{children}</CardBody>
    </Card>
  );
}

function Groupe({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <div className="grid gap-2">
      <p className="text-sm font-semibold text-fg-muted">{titre}</p>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

/**
 * Référence des composants et des règles d’écriture, dans les deux thèmes.
 * Visible uniquement en développement.
 */
export function SoclePage() {
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [retrait, setRetrait] = useState<LotDemo | null>(null);
  const [fiche, setFiche] = useState<LotDemo | null>(null);
  const [alertePeremption, setAlertePeremption] = useState(true);
  const [alerteStock, setAlerteStock] = useState(false);

  const lotsFiltres = lots.filter((l) => {
    if (filtre === "surveiller") return aSurveiller(l);
    if (filtre === "bloques") return l.statut !== "DISPONIBLE";
    return true;
  });

  return (
    <>
      <PageHeader
        title="Socle"
        description="Composants et règles d’écriture communs à tous les écrans. Page visible uniquement en développement."
      />

      <div className="grid grid-cols-1 gap-6">
        <Section title="Règles d’écriture" description="À respecter sur chaque écran, pour qu’il soit compris sans formation.">
          <Table>
            <caption className="sr-only">Règles d’écriture</caption>
            <THead>
              <Tr>
                <Th>Règle</Th>
                <Th>Exemple</Th>
              </Tr>
            </THead>
            <TBody>
              {regles.map((r) => (
                <Tr key={r.regle}>
                  <Td className="font-semibold text-fg">{r.regle}</Td>
                  <Td className="text-fg-muted">{r.exemple}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </Section>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Section title="Boutons" description="Le bouton plein est réservé à l’action principale de la zone.">
            <div className="grid gap-5">
              <Groupe titre="Usages">
                <Button variant="primary" icon={Check}>
                  Valider la commande
                </Button>
                <Button icon={Printer}>Imprimer le bon</Button>
                <Button variant="ghost">Annuler</Button>
                <Button variant="danger" icon={ShieldAlert}>
                  Rappeler le lot
                </Button>
              </Groupe>
              <Groupe titre="États">
                <Button variant="primary" loading>
                  Enregistrement
                </Button>
                <Button disabled>Indisponible</Button>
                <Button size="sm">Petit format, dans un tableau</Button>
              </Groupe>
            </div>
          </Section>

          <Section title="Étiquettes" description="Chaque statut a un mot et une couleur fixes, identiques partout.">
            <div className="grid gap-5">
              <Groupe titre="Commandes">
                {Object.entries(statutCommande).map(([k, s]) => (
                  <Badge key={k} tone={s.tone} dot>
                    {s.label}
                  </Badge>
                ))}
              </Groupe>
              <Groupe titre="Lots">
                {Object.entries(statutLot).map(([k, s]) => (
                  <Badge key={k} tone={s.tone}>
                    {s.label}
                  </Badge>
                ))}
              </Groupe>
              <Groupe titre="Alertes">
                {Object.entries(niveauAlerteInfo).map(([k, s]) => (
                  <Badge key={k} tone={s.tone} dot>
                    {s.label}
                  </Badge>
                ))}
                {Object.entries(typeAlerteInfo).map(([k, s]) => (
                  <Badge key={k} tone={s.tone}>
                    {s.label}
                  </Badge>
                ))}
              </Groupe>
            </div>
          </Section>
        </div>

        <Card>
          <CardHeader
            title="Filtres et tableau"
            description={`Filtre en boutons au-dessus de la liste ; une ligne, une action nommée. Seuil de péremption : ${SEUIL_PEREMPTION} jours.`}
          />
          <div className="px-5 pb-4">
            <Pastilles
              titre="Afficher"
              valeur={filtre}
              onChange={setFiltre}
              options={[
                { id: "tous", label: "Tous les lots", n: lots.length },
                { id: "surveiller", label: "À surveiller", n: lots.filter(aSurveiller).length },
                { id: "bloques", label: "Non disponibles", n: lots.filter((l) => l.statut !== "DISPONIBLE").length },
              ]}
            />
          </div>
          <Table>
            <caption className="sr-only">Lots de démonstration</caption>
            <THead>
              <Tr>
                <Th>Produit</Th>
                <Th className="hidden xl:table-cell">Lot</Th>
                <Th>Péremption</Th>
                <Th numeric className="hidden xl:table-cell">
                  Quantité
                </Th>
                <Th>Statut</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </Tr>
            </THead>
            <TBody>
              {lotsFiltres.map((l) => {
                const etat = etatPeremption(l.peremption, SEUIL_PEREMPTION);
                const s = statutLot[l.statut];
                return (
                  <Tr key={l.lot}>
                    <Td>
                      <p className="font-semibold text-fg">{l.produit}</p>
                      <p className="text-sm text-fg-muted">{l.forme}</p>
                    </Td>
                    <Td className="hidden xl:table-cell">
                      <span className="font-mono whitespace-nowrap">{l.lot}</span>
                    </Td>
                    <Td>
                      <p className="whitespace-nowrap text-fg">{formatDate(l.peremption)}</p>
                      <p className={`t-${etat.tone} text-sm whitespace-nowrap text-tone-ink`}>
                        {etat.jours < 0 ? `Dépassée de ${-etat.jours} jours` : `${etat.jours} jours restants`}
                      </p>
                    </Td>
                    <Td numeric className="hidden whitespace-nowrap xl:table-cell">
                      {formatNombre(l.quantite)} unités
                    </Td>
                    <Td>
                      <Badge tone={s.tone}>{s.label}</Badge>
                    </Td>
                    <Td className="text-right">
                      <Button size="sm" className="whitespace-nowrap" onClick={() => setFiche(l)}>
                        Voir la fiche
                      </Button>
                    </Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        </Card>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Section title="Formulaire" description="Libellé au-dessus du champ, aide en dessous, erreur en clair.">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField label="Numéro de lot" required placeholder="Ex. IBU400-2708B" hint="Tel qu’imprimé sur l’emballage." />
              <TextField label="Date de péremption" type="date" required />
              <SelectField label="Fournisseur" defaultValue="">
                <option value="" disabled>
                  Choisir un fournisseur
                </option>
                <option>Laborex CI</option>
                <option>COPHARMA</option>
                <option>Ubipharm</option>
              </SelectField>
              <TextField
                label="Quantité reçue"
                inputMode="numeric"
                defaultValue="0"
                error="La quantité doit être supérieure à zéro."
              />
              <TextField label="Rechercher un produit" icon={Search} placeholder="Nom ou code du produit" className="sm:col-span-2" />
            </div>
          </Section>

          <Section title="Réglages et confirmations" description="Un interrupteur dit ce qu’il active ; une action grave demande confirmation.">
            <div className="grid gap-5">
              <Switch
                checked={alertePeremption}
                onChange={setAlertePeremption}
                label="Alerte de péremption"
                description="Signaler les lots qui passent sous le seuil de 90 jours."
              />
              <Switch
                checked={alerteStock}
                onChange={setAlerteStock}
                label="Alerte de stock minimal"
                description="Signaler les produits sous leur stock minimum."
              />
              <div className="flex flex-wrap gap-3 border-t border-line pt-5">
                <Button variant="danger" onClick={() => setRetrait(lots[0] ?? null)}>
                  Retirer un lot du stock
                </Button>
                <Button onClick={() => setFiche(lots[2] ?? null)}>Ouvrir une fiche</Button>
              </div>
            </div>
          </Section>
        </div>
      </div>

      <Dialog
        open={retrait !== null}
        onClose={() => setRetrait(null)}
        size="sm"
        title="Retirer ce lot du stock ?"
        description={
          retrait
            ? `Les ${formatNombre(retrait.quantite)} unités du lot ${retrait.lot} ne pourront plus être vendues. Cette action est enregistrée dans les mouvements.`
            : undefined
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setRetrait(null)}>
              Annuler
            </Button>
            <Button variant="danger" onClick={() => setRetrait(null)}>
              Retirer le lot
            </Button>
          </>
        }
      />

      <Sheet
        open={fiche !== null}
        onClose={() => setFiche(null)}
        title={fiche ? fiche.produit : "Lot"}
        description={fiche ? `Lot ${fiche.lot}` : undefined}
      >
        {fiche ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3">
            <dt className="text-sm text-fg-muted">Présentation</dt>
            <dd className="text-fg">{fiche.forme}</dd>
            <dt className="text-sm text-fg-muted">Emplacement</dt>
            <dd className="text-fg">{fiche.emplacement}</dd>
            <dt className="text-sm text-fg-muted">Péremption</dt>
            <dd className="text-fg">{formatDate(fiche.peremption)}</dd>
            <dt className="text-sm text-fg-muted">Quantité</dt>
            <dd className="text-fg tabular-nums">{formatNombre(fiche.quantite)} unités</dd>
            <dt className="text-sm text-fg-muted">Statut</dt>
            <dd>
              <Badge tone={statutLot[fiche.statut].tone}>{statutLot[fiche.statut].label}</Badge>
            </dd>
          </dl>
        ) : null}
      </Sheet>
    </>
  );
}
