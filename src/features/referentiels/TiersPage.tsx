import { useQuery } from "@tanstack/react-query";
import { Ban, Building2, Pencil, Plus, RotateCcw, Search, Store } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { clients, fournisseurs, type Ressource } from "@/api/ressources";
import type { Fournisseur, FournisseurSaisie, TypeClient } from "@/api/types";
import { useMoi } from "@/app/session";
import { PageHeader } from "@/components/layout/PageHeader";
import { Annonce, ErreurFormulaire, useAnnonce } from "@/components/liste/Annonce";
import { EtatListe } from "@/components/liste/EtatListe";
import { PiedFiche } from "@/components/liste/PiedFiche";
import { Badge, type Tone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Dialog";
import { SelectField, TextField } from "@/components/ui/Field";
import { Pastilles } from "@/components/ui/Pastilles";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/Table";
import { aLeDroit, type Action } from "@/domain/permissions";
import { validerClient, validerFournisseur, type SaisieClient } from "@/domain/validationReferentiels";
import { useFormulaire } from "@/lib/useFormulaire";
import { useValeurPosee } from "@/lib/useValeurPosee";

/**
 * Fournisseurs (F-07) et clients (F-06) partagent la même fiche de contact ;
 * le client y ajoute son type et une adresse de livraison obligatoire.
 */

export type Tiers = Fournisseur & { type?: TypeClient };
type SaisieApi = FournisseurSaisie & { type?: TypeClient };

export const typesClient: Record<TypeClient, { label: string; tone: Tone }> = {
  PHARMACIE: { label: "Pharmacie", tone: "teal" },
  STRUCTURE_SANTE: { label: "Structure de santé", tone: "indigo" },
};

export interface Genre {
  estClient: boolean;
  ressource: Ressource<Tiers, SaisieApi>;
  droit: Action;
  titre: string;
  description: string;
  nouveau: string;
  unite: [string, string];
  vide: string;
}

export const genres = {
  fournisseur: {
    estClient: false,
    ressource: fournisseurs as unknown as Ressource<Tiers, SaisieApi>,
    droit: "referentiels.gerer",
    titre: "Fournisseurs",
    description: "Grossistes et laboratoires qui approvisionnent la DPCI. Leur nom apparaît à la réception des lots.",
    nouveau: "Ajouter un fournisseur",
    unite: ["fournisseur", "fournisseurs"],
    vide: "Ajoutez le premier fournisseur avec « Ajouter un fournisseur ».",
  },
  client: {
    estClient: true,
    ressource: clients as unknown as Ressource<Tiers, SaisieApi>,
    droit: "clients.gerer",
    titre: "Clients",
    description: "Pharmacies et structures de santé livrées par la DPCI.",
    nouveau: "Ajouter un client",
    unite: ["client", "clients"],
    vide: "Ajoutez la première pharmacie cliente.",
  },
} satisfies Record<string, Genre>;

export const FournisseursPage = () => <TiersPage genre={genres.fournisseur} />;

export type Edition = { mode: "creation" } | { mode: "modification"; tiers: Tiers };

function TiersPage({ genre }: { genre: Genre }) {
  const moi = useMoi();
  const peutGerer = aLeDroit(moi.role, genre.droit);
  const [recherche, setRecherche] = useState("");
  const [type, setType] = useState<TypeClient | "">("");
  const [actif, setActif] = useState<"true" | "false" | "">("true");
  const [edition, setEdition] = useState<Edition | null>(null);
  const { annonce, confirmer, signaler, fermer } = useAnnonce();

  const liste = useQuery(
    genre.ressource.liste({
      search: useValeurPosee(recherche) || undefined,
      type: type || undefined,
      actif: actif || undefined,
    }),
  );
  const modifier = genre.ressource.useModifier();
  const filtresActifs = Boolean(recherche || type || actif !== "true");

  function basculer(t: Tiers) {
    modifier.mutate(
      { id: t.id, actif: !t.actif },
      {
        onSuccess: () => confirmer(t.actif ? `${t.nom} désactivé.` : `${t.nom} réactivé.`),
        onError: (e) => signaler(e.message),
      },
    );
  }

  return (
    <>
      <PageHeader
        title={genre.titre}
        description={genre.description}
        actions={
          peutGerer ? (
            <Button variant="primary" icon={Plus} onClick={() => setEdition({ mode: "creation" })}>
              {genre.nouveau}
            </Button>
          ) : null
        }
      />

      <Annonce annonce={annonce} onClose={fermer} />

      <Card>
        <div className="grid gap-4 border-b border-line p-4 sm:p-5">
          <TextField
            label={`Rechercher un ${genre.unite[0]}`}
            type="search"
            icon={Search}
            placeholder="Nom, code ou personne à contacter"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            className="sm:max-w-lg"
          />
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:gap-8">
            {genre.estClient ? (
              <Pastilles
                titre="Type"
                valeur={type}
                onChange={setType}
                options={[
                  { id: "", label: "Tous" },
                  ...(Object.keys(typesClient) as TypeClient[]).map((k) => ({ id: k, label: typesClient[k].label })),
                ]}
              />
            ) : null}
            <Pastilles
              titre="Afficher"
              valeur={actif}
              onChange={setActif}
              options={[
                { id: "true", label: "Actifs" },
                { id: "false", label: "Désactivés" },
                { id: "", label: "Tous" },
              ]}
            />
          </div>
        </div>

        <EtatListe
          requete={liste}
          chargement="Chargement…"
          unite={genre.unite}
          icone={genre.estClient ? Store : Building2}
          vide={{ titre: `Aucun ${genre.unite[0]}`, texte: genre.vide }}
          filtresActifs={filtresActifs}
          onEffacerFiltres={() => {
            setRecherche("");
            setType("");
            setActif("true");
          }}
        >
          {(elements) => (
            <Table>
              <caption className="sr-only">{genre.titre}</caption>
              <THead>
                <Tr>
                  <Th>Nom</Th>
                  {genre.estClient ? <Th className="hidden md:table-cell">Type</Th> : null}
                  <Th className="hidden md:table-cell">Contact</Th>
                  <Th className="hidden xl:table-cell">Adresse</Th>
                  <Th>Statut</Th>
                  {peutGerer ? (
                    <Th>
                      <span className="sr-only">Actions</span>
                    </Th>
                  ) : null}
                </Tr>
              </THead>
              <TBody>
                {elements.map((t) => (
                  <Tr key={t.id}>
                    <Td>
                      <p className="font-semibold text-fg">{t.nom}</p>
                      <p className="font-mono text-sm text-fg-muted">{t.code}</p>
                    </Td>
                    {genre.estClient && t.type ? (
                      <Td className="hidden md:table-cell">
                        <Badge tone={typesClient[t.type].tone}>{typesClient[t.type].label}</Badge>
                      </Td>
                    ) : null}
                    <Td className="hidden md:table-cell">
                      <p className="text-fg">{t.contact || "Personne non renseignée"}</p>
                      <a href={`tel:${t.telephone.replaceAll(" ", "")}`} className="block text-sm text-accent-ink underline-offset-4 hover:underline">
                        {t.telephone}
                      </a>
                      {t.email ? (
                        <a href={`mailto:${t.email}`} className="block text-sm text-fg-muted underline-offset-4 hover:underline">
                          {t.email}
                        </a>
                      ) : null}
                    </Td>
                    <Td className="hidden max-w-80 text-fg-muted xl:table-cell">{t.adresse || "Non renseignée"}</Td>
                    <Td>
                      <Badge tone={t.actif ? "green" : "slate"} dot>
                        {t.actif ? "Actif" : "Désactivé"}
                      </Badge>
                    </Td>
                    {peutGerer ? (
                      <Td className="text-right">
                        <div className="flex flex-wrap justify-end gap-2">
                          <Button size="sm" icon={Pencil} className="w-32" onClick={() => setEdition({ mode: "modification", tiers: t })}>
                            Modifier
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={t.actif ? Ban : RotateCcw}
                            className="w-32"
                            loading={modifier.isPending && modifier.variables?.id === t.id}
                            onClick={() => basculer(t)}
                          >
                            {t.actif ? "Désactiver" : "Réactiver"}
                          </Button>
                        </div>
                      </Td>
                    ) : null}
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}
        </EtatListe>
      </Card>

      <Sheet
        open={edition !== null}
        onClose={() => setEdition(null)}
        title={edition?.mode === "modification" ? `Modifier ${edition.tiers.nom}` : genre.nouveau}
        description={edition?.mode === "modification" ? `Code ${edition.tiers.code}` : "Le code est attribué à l’enregistrement."}
        bodyClassName="flex flex-col"
      >
        {edition ? (
          <FormulaireTiers
            key={edition.mode === "modification" ? edition.tiers.id : "creation"}
            genre={genre}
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

function initiales(edition: Edition): SaisieClient {
  if (edition.mode === "creation") return { nom: "", type: "", contact: "", telephone: "", email: "", adresse: "" };
  const t = edition.tiers;
  return { nom: t.nom, type: t.type ?? "", contact: t.contact, telephone: t.telephone, email: t.email, adresse: t.adresse };
}

interface FormProps {
  genre: Genre;
  edition: Edition;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function FormulaireTiers({ genre, edition, onClose, onSaved }: FormProps) {
  const formId = useId();
  const { saisie, erreurGlobale, champ, valider, surEchec } = useFormulaire(() => initiales(edition));
  const creer = genre.ressource.useCreer();
  const modifier = genre.ressource.useModifier();

  function envoyer(e: FormEvent) {
    e.preventDefault();
    if (!valider((s) => (genre.estClient ? validerClient(s) : validerFournisseur(s)))) return;
    const donnees: SaisieApi = {
      nom: saisie.nom.trim(),
      contact: saisie.contact.trim(),
      telephone: saisie.telephone.trim(),
      email: saisie.email.trim(),
      adresse: saisie.adresse.trim(),
      ...(genre.estClient ? { type: saisie.type as TypeClient } : {}),
    };
    if (edition.mode === "creation") {
      creer.mutate(donnees, { onSuccess: (t) => onSaved(`${t.nom} enregistré sous le code ${t.code}.`), onError: surEchec });
    } else {
      modifier.mutate(
        { id: edition.tiers.id, ...donnees },
        { onSuccess: (t) => onSaved(`${t.nom} mis à jour.`), onError: surEchec },
      );
    }
  }

  return (
    <>
      <form id={formId} onSubmit={envoyer} noValidate className="mb-6 grid gap-4 pt-1">
        <ErreurFormulaire message={erreurGlobale} />
        <TextField label={genre.estClient ? "Raison sociale" : "Nom"} required autoComplete="off" {...champ("nom")} />
        {genre.estClient ? (
          <SelectField label="Type" required {...champ("type")}>
            <option value="" disabled>
              Choisir un type
            </option>
            {Object.entries(typesClient).map(([cle, t]) => (
              <option key={cle} value={cle}>
                {t.label}
              </option>
            ))}
          </SelectField>
        ) : null}
        <TextField label="Personne à contacter" autoComplete="off" {...champ("contact")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Téléphone" type="tel" required autoComplete="off" {...champ("telephone")} />
          <TextField label="Adresse e-mail" type="email" autoComplete="off" {...champ("email")} />
        </div>
        <TextField
          label={genre.estClient ? "Adresse de livraison" : "Adresse"}
          required={genre.estClient}
          autoComplete="off"
          {...champ("adresse")}
        />
      </form>
      <PiedFiche
        formId={formId}
        enCours={creer.isPending || modifier.isPending}
        onClose={onClose}
        libelle={edition.mode === "creation" ? "Enregistrer" : "Enregistrer les modifications"}
      />
    </>
  );
}
