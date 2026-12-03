import { useQuery } from "@tanstack/react-query";
import { Pencil, Search, UserCheck, UserPlus, Users, UserX } from "lucide-react";
import { useState } from "react";
import type { FiltresUtilisateurs, StatutUtilisateur, Utilisateur } from "@/api/types";
import { useModifierUtilisateur, utilisateursQuery } from "@/api/utilisateurs";
import { useMoi } from "@/app/session";
import { PageHeader } from "@/components/layout/PageHeader";
import { Annonce, useAnnonce } from "@/components/liste/Annonce";
import { EtatListe } from "@/components/liste/EtatListe";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { SelectField, TextField } from "@/components/ui/Field";
import { Pastilles } from "@/components/ui/Pastilles";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/Table";
import { estRole, role as roleInfo, roles } from "@/domain/roles";
import { formatDateHeure } from "@/lib/format";
import { useValeurPosee } from "@/lib/useValeurPosee";
import { FormulaireUtilisateur, type Edition } from "./FormulaireUtilisateur";

export function UtilisateursPage() {
  const moi = useMoi();
  const [recherche, setRecherche] = useState("");
  const [role, setRole] = useState("");
  const [statut, setStatut] = useState<StatutUtilisateur | "">("");
  const [edition, setEdition] = useState<Edition | null>(null);
  const [aDesactiver, setADesactiver] = useState<Utilisateur | null>(null);
  const { annonce, confirmer, signaler, fermer } = useAnnonce();

  const filtres: FiltresUtilisateurs = {
    search: useValeurPosee(recherche) || undefined,
    role: estRole(role) ? role : undefined,
    statut: statut || undefined,
  };
  const liste = useQuery(utilisateursQuery(filtres));
  const modifier = useModifierUtilisateur();
  const filtresActifs = Boolean(recherche || role || statut);

  function effacerFiltres() {
    setRecherche("");
    setRole("");
    setStatut("");
  }

  function changerStatut(u: Utilisateur, suivant: StatutUtilisateur) {
    modifier.mutate(
      { id: u.id, statut: suivant },
      {
        onSuccess: () => {
          setADesactiver(null);
          confirmer(suivant === "ACTIF" ? `Compte de ${u.nom} réactivé.` : `Compte de ${u.nom} désactivé.`);
        },
        onError: (e) => {
          setADesactiver(null);
          signaler(e.message);
        },
      },
    );
  }

  return (
    <>
      <PageHeader
        title="Utilisateurs"
        description="Comptes du personnel et des clients. Le rôle décide des écrans que chacun peut ouvrir."
        actions={
          <Button variant="primary" icon={UserPlus} onClick={() => setEdition({ mode: "creation" })}>
            Créer un compte
          </Button>
        }
      />

      <Annonce annonce={annonce} onClose={fermer} />

      <Card>
        <div className="grid gap-4 border-b border-line p-4 sm:p-5">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,28rem)_minmax(0,16rem)]">
            <TextField
              label="Rechercher un compte"
              type="search"
              icon={Search}
              placeholder="Nom, identifiant ou e-mail"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
            />
            <SelectField label="Rôle" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="">Tous les rôles</option>
              {roles.map((r) => (
                <option key={r} value={r}>
                  {roleInfo[r].label}
                </option>
              ))}
            </SelectField>
          </div>
          <Pastilles
            titre="Afficher"
            valeur={statut}
            onChange={setStatut}
            options={[
              { id: "", label: "Tous les comptes" },
              { id: "ACTIF", label: "Actifs" },
              { id: "INACTIF", label: "Désactivés" },
            ]}
          />
        </div>

        <EtatListe
          requete={liste}
          chargement="Chargement des comptes…"
          unite={["compte", "comptes"]}
          icone={Users}
          vide={{ titre: "Aucun compte", texte: "Créez le premier compte du personnel." }}
          filtresActifs={filtresActifs}
          onEffacerFiltres={effacerFiltres}
        >
          {(utilisateurs) => (
            <Table>
              <caption className="sr-only">Comptes utilisateurs</caption>
              <THead>
                <Tr>
                  <Th>Utilisateur</Th>
                  <Th className="hidden 2xl:table-cell">Identifiant</Th>
                  <Th>Rôle</Th>
                  <Th className="hidden 2xl:table-cell">Fonction</Th>
                  <Th className="hidden xl:table-cell">Statut</Th>
                  <Th className="hidden 2xl:table-cell">Dernière connexion</Th>
                  <Th>
                    <span className="sr-only">Actions</span>
                  </Th>
                </Tr>
              </THead>
              <TBody>
                {utilisateurs.map((u) => (
                  <LigneUtilisateur
                    key={u.id}
                    utilisateur={u}
                    estMoi={u.id === moi.id}
                    onModifier={() => setEdition({ mode: "modification", utilisateur: u })}
                    onDesactiver={() => setADesactiver(u)}
                    onReactiver={() => changerStatut(u, "ACTIF")}
                  />
                ))}
              </TBody>
            </Table>
          )}
        </EtatListe>
      </Card>

      <FormulaireUtilisateur
        edition={edition}
        moiId={moi.id}
        onClose={() => setEdition(null)}
        onSaved={(texte) => {
          setEdition(null);
          confirmer(texte);
        }}
      />

      <Dialog
        open={aDesactiver !== null}
        onClose={() => setADesactiver(null)}
        size="sm"
        title="Désactiver ce compte ?"
        description={
          aDesactiver
            ? `${aDesactiver.nom} ne pourra plus se connecter. Le compte peut être réactivé à tout moment.`
            : undefined
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setADesactiver(null)} disabled={modifier.isPending}>
              Annuler
            </Button>
            <Button
              variant="danger"
              loading={modifier.isPending}
              onClick={() => aDesactiver && changerStatut(aDesactiver, "INACTIF")}
            >
              Désactiver le compte
            </Button>
          </>
        }
      />
    </>
  );
}

interface LigneProps {
  utilisateur: Utilisateur;
  estMoi: boolean;
  onModifier: () => void;
  onDesactiver: () => void;
  onReactiver: () => void;
}

function LigneUtilisateur({ utilisateur: u, estMoi, onModifier, onDesactiver, onReactiver }: LigneProps) {
  const actif = u.statut === "ACTIF";
  return (
    <Tr>
      <Td>
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={u.nom} />
          <div className="min-w-0">
            <p className="truncate font-semibold text-fg">
              {u.nom}
              {estMoi ? <span className="ml-1.5 text-sm font-normal text-fg-muted">(vous)</span> : null}
            </p>
            <p className="truncate text-sm text-fg-muted">{u.email}</p>
            {actif ? null : (
              <p className="mt-1 xl:hidden">
                <Badge tone="slate" dot>
                  Désactivé
                </Badge>
              </p>
            )}
          </div>
        </div>
      </Td>
      <Td className="hidden text-fg-muted 2xl:table-cell">{u.identifiant}</Td>
      <Td>
        <Badge tone={roleInfo[u.role].tone}>{roleInfo[u.role].label}</Badge>
      </Td>
      <Td className="hidden text-fg-muted 2xl:table-cell">{u.fonction || "Non renseignée"}</Td>
      <Td className="hidden xl:table-cell">
        <Badge tone={actif ? "green" : "slate"} dot>
          {actif ? "Actif" : "Désactivé"}
        </Badge>
      </Td>
      <Td className="hidden whitespace-nowrap text-fg-muted 2xl:table-cell">
        {u.derniere_connexion ? formatDateHeure(u.derniere_connexion) : "Jamais"}
      </Td>
      <Td className="text-right">
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="sm" icon={Pencil} className="w-32" onClick={onModifier}>
            Modifier
          </Button>
          {/* Emplacement de largeur fixe, gardé vide pour son propre compte : les boutons restent alignés. */}
          {actif ? (
            estMoi ? (
              <span aria-hidden className="w-32" />
            ) : (
              <Button size="sm" variant="ghost" icon={UserX} className="w-32" onClick={onDesactiver}>
                Désactiver
              </Button>
            )
          ) : (
            <Button size="sm" variant="ghost" icon={UserCheck} className="w-32" onClick={onReactiver}>
              Réactiver
            </Button>
          )}
        </div>
      </Td>
    </Tr>
  );
}
