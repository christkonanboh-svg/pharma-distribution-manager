import { useQuery } from "@tanstack/react-query";
import { Ban, Package, PackagePlus, Pencil, RotateCcw, Search } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { categoriesQuery, produits } from "@/api/ressources";
import type { Produit } from "@/api/types";
import { useMoi } from "@/app/session";
import { PageHeader } from "@/components/layout/PageHeader";
import { Annonce, ErreurFormulaire, useAnnonce } from "@/components/liste/Annonce";
import { EtatListe } from "@/components/liste/EtatListe";
import { PiedFiche } from "@/components/liste/PiedFiche";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Dialog";
import { SelectField, TextField } from "@/components/ui/Field";
import { Pastilles } from "@/components/ui/Pastilles";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/Table";
import { aLeDroit } from "@/domain/permissions";
import { etatStockInfo, type EtatStock } from "@/domain/stock";
import { validerProduit, type SaisieProduit } from "@/domain/validationReferentiels";
import { formatFcfa, formatNombre } from "@/lib/format";
import { useFormulaire } from "@/lib/useFormulaire";
import { useValeurPosee } from "@/lib/useValeurPosee";

type Edition = { mode: "creation" } | { mode: "modification"; produit: Produit };

const etats = Object.keys(etatStockInfo) as EtatStock[];

/** Catalogue des produits (F-05) avec le stock disponible calculé (RG-04, RG-05). */
export function ProduitsPage() {
  const moi = useMoi();
  const peutGerer = aLeDroit(moi.role, "referentiels.gerer");
  const [recherche, setRecherche] = useState("");
  const [categorie, setCategorie] = useState("");
  const [etat, setEtat] = useState<EtatStock | "">("");
  const [actif, setActif] = useState<"true" | "false" | "">("true");
  const [edition, setEdition] = useState<Edition | null>(null);
  const { annonce, confirmer, signaler, fermer } = useAnnonce();

  const liste = useQuery(
    produits.liste({
      search: useValeurPosee(recherche) || undefined,
      categorie: categorie || undefined,
      etat: etat || undefined,
      actif: actif || undefined,
    }),
  );
  const categories = useQuery(categoriesQuery).data ?? [];
  const modifier = produits.useModifier();
  const filtresActifs = Boolean(recherche || categorie || etat || actif !== "true");

  function basculer(p: Produit) {
    modifier.mutate(
      { id: p.id, actif: !p.actif },
      {
        onSuccess: () => confirmer(p.actif ? `${p.designation} retiré du catalogue.` : `${p.designation} remis au catalogue.`),
        onError: (e) => signaler(e.message),
      },
    );
  }

  return (
    <>
      <PageHeader
        title="Produits"
        description="Les produits distribués, leur prix de cession et le stock minimum en dessous duquel une alerte se déclenche."
        actions={
          peutGerer ? (
            <Button variant="primary" icon={PackagePlus} onClick={() => setEdition({ mode: "creation" })}>
              Ajouter un produit
            </Button>
          ) : null
        }
      />

      <Annonce annonce={annonce} onClose={fermer} />

      <Card>
        <div className="grid gap-4 border-b border-line p-4 sm:p-5">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,28rem)_minmax(0,16rem)]">
            <TextField
              label="Rechercher un produit"
              type="search"
              icon={Search}
              placeholder="Nom ou code du produit"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
            />
            <SelectField label="Catégorie" value={categorie} onChange={(e) => setCategorie(e.target.value)}>
              <option value="">Toutes les catégories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:gap-8">
            <Pastilles
              titre="Stock"
              valeur={etat}
              onChange={setEtat}
              options={[{ id: "", label: "Tous" }, ...etats.map((x) => ({ id: x, label: etatStockInfo[x].label }))]}
            />
            <Pastilles
              titre="Afficher"
              valeur={actif}
              onChange={setActif}
              options={[
                { id: "true", label: "Au catalogue" },
                { id: "false", label: "Retirés" },
                { id: "", label: "Tous" },
              ]}
            />
          </div>
        </div>

        <EtatListe
          requete={liste}
          chargement="Chargement des produits…"
          unite={["produit", "produits"]}
          icone={Package}
          vide={{ titre: "Aucun produit", texte: "Ajoutez le premier produit distribué avec « Ajouter un produit »." }}
          filtresActifs={filtresActifs}
          onEffacerFiltres={() => {
            setRecherche("");
            setCategorie("");
            setEtat("");
            setActif("true");
          }}
        >
          {(elements) => (
            <Table>
              <caption className="sr-only">Produits</caption>
              <THead>
                <Tr>
                  <Th>Produit</Th>
                  <Th className="hidden 2xl:table-cell">Catégorie</Th>
                  <Th numeric className="hidden xl:table-cell">
                    Prix unitaire
                  </Th>
                  <Th>En stock</Th>
                  {peutGerer ? (
                    <Th>
                      <span className="sr-only">Actions</span>
                    </Th>
                  ) : null}
                </Tr>
              </THead>
              <TBody>
                {elements.map((p) => {
                  const presentation = [p.forme, p.dosage].filter(Boolean).join(", ");
                  return (
                    <Tr key={p.id}>
                      <Td>
                        <p className="font-semibold text-fg">{p.designation}</p>
                        <p className="text-sm text-fg-muted">
                          <span className="font-mono">{p.code}</span>
                          {presentation ? ` · ${presentation}` : ""}
                        </p>
                        {p.actif ? null : (
                          <p className="mt-1">
                            <Badge tone="slate">Retiré du catalogue</Badge>
                          </p>
                        )}
                      </Td>
                      <Td className="hidden text-fg-muted 2xl:table-cell">{p.categorie}</Td>
                      <Td numeric className="hidden whitespace-nowrap xl:table-cell">
                        {formatFcfa(p.prix_unitaire)}
                      </Td>
                      <Td className="whitespace-nowrap">
                        <Badge tone={etatStockInfo[p.etat_stock].tone} dot>
                          {etatStockInfo[p.etat_stock].label}
                        </Badge>
                        <p className="mt-1 font-semibold text-fg tabular-nums">{formatNombre(p.stock_disponible)} unités</p>
                        <p className="text-sm text-fg-muted">minimum {formatNombre(p.seuil_stock_minimal)}</p>
                      </Td>
                      {peutGerer ? (
                        <Td className="text-right">
                          <div className="flex flex-wrap justify-end gap-2">
                            <Button size="sm" icon={Pencil} className="w-32" onClick={() => setEdition({ mode: "modification", produit: p })}>
                              Modifier
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              icon={p.actif ? Ban : RotateCcw}
                              className="w-56 whitespace-nowrap"
                              loading={modifier.isPending && modifier.variables?.id === p.id}
                              onClick={() => basculer(p)}
                            >
                              {p.actif ? "Retirer du catalogue" : "Remettre au catalogue"}
                            </Button>
                          </div>
                        </Td>
                      ) : null}
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
          )}
        </EtatListe>
      </Card>

      <Sheet
        open={edition !== null}
        onClose={() => setEdition(null)}
        title={edition?.mode === "modification" ? `Modifier ${edition.produit.designation}` : "Ajouter un produit"}
        description={edition?.mode === "modification" ? `Code ${edition.produit.code}` : "Le produit est au catalogue dès son enregistrement."}
        bodyClassName="flex flex-col"
      >
        {edition ? (
          <FormulaireProduit
            key={edition.mode === "modification" ? edition.produit.id : "creation"}
            edition={edition}
            categories={categories}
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

function initiales(edition: Edition): SaisieProduit {
  if (edition.mode === "creation") {
    return { code: "", designation: "", forme: "", dosage: "", categorie: "", prix_unitaire: "", seuil_stock_minimal: "" };
  }
  const p = edition.produit;
  return {
    code: p.code,
    designation: p.designation,
    forme: p.forme,
    dosage: p.dosage,
    categorie: p.categorie,
    prix_unitaire: String(p.prix_unitaire),
    seuil_stock_minimal: String(p.seuil_stock_minimal),
  };
}

interface FormProps {
  edition: Edition;
  categories: string[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

function FormulaireProduit({ edition, categories, onClose, onSaved }: FormProps) {
  const formId = useId();
  const listeId = useId();
  const { saisie, erreurGlobale, champ, valider, surEchec } = useFormulaire(() => initiales(edition));
  const creer = produits.useCreer();
  const modifier = produits.useModifier();

  function envoyer(e: FormEvent) {
    e.preventDefault();
    if (!valider(validerProduit)) return;
    const donnees = {
      code: saisie.code.trim().toUpperCase(),
      designation: saisie.designation.trim(),
      forme: saisie.forme.trim(),
      dosage: saisie.dosage.trim(),
      categorie: saisie.categorie.trim(),
      prix_unitaire: Number(saisie.prix_unitaire),
      seuil_stock_minimal: Number(saisie.seuil_stock_minimal),
    };
    if (edition.mode === "creation") {
      creer.mutate(donnees, { onSuccess: (p) => onSaved(`${p.designation} ajouté au catalogue.`), onError: surEchec });
    } else {
      modifier.mutate(
        { id: edition.produit.id, ...donnees },
        { onSuccess: (p) => onSaved(`${p.designation} mis à jour.`), onError: surEchec },
      );
    }
  }

  return (
    <>
      <form id={formId} onSubmit={envoyer} noValidate className="mb-6 grid gap-4 pt-1">
        <ErreurFormulaire message={erreurGlobale} />
        <TextField label="Code du produit" required autoComplete="off" spellCheck={false} hint="Ex. PAR-1000. Il sert à retrouver le produit." {...champ("code")} />
        <TextField label="Nom du produit" required autoComplete="off" placeholder="Paracétamol 500 mg" {...champ("designation")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Forme" required autoComplete="off" placeholder="Comprimé" {...champ("forme")} />
          <TextField label="Dosage" autoComplete="off" placeholder="500 mg" {...champ("dosage")} />
        </div>
        <TextField label="Catégorie" required autoComplete="off" list={listeId} {...champ("categorie")} />
        <datalist id={listeId}>
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Prix unitaire (FCFA)" required inputMode="numeric" {...champ("prix_unitaire")} />
          <TextField
            label="Stock minimum"
            required
            inputMode="numeric"
            hint="En unités. En dessous, une alerte « Stock bas » se déclenche."
            {...champ("seuil_stock_minimal")}
          />
        </div>
      </form>
      <PiedFiche
        formId={formId}
        enCours={creer.isPending || modifier.isPending}
        onClose={onClose}
        libelle={edition.mode === "creation" ? "Ajouter le produit" : "Enregistrer les modifications"}
      />
    </>
  );
}
