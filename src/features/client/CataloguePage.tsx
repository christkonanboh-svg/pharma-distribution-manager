import { useQuery } from "@tanstack/react-query";
import { Check, PackageSearch, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { catalogueQuery } from "@/api/espaceClient";
import type { ProduitCatalogue } from "@/api/types";
import { PageHeader } from "@/components/layout/PageHeader";
import { EtatListe } from "@/components/liste/EtatListe";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextField } from "@/components/ui/Field";
import { Pastilles } from "@/components/ui/Pastilles";
import { disponibiliteClientInfo } from "@/domain/stock";
import { cn } from "@/lib/cn";
import { formatFcfa } from "@/lib/format";
import { useValeurPosee } from "@/lib/useValeurPosee";
import { usePanier } from "./panier";

function LigneProduit({ produit }: { produit: ProduitCatalogue }) {
  const panier = usePanier();
  const dispo = disponibiliteClientInfo[produit.disponibilite];
  const dansPanier = panier.lignes.find((l) => l.produit.id === produit.id);
  const rupture = produit.disponibilite === "RUPTURE";
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-6">
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-fg">{produit.designation}</p>
        <p className="mt-0.5 text-sm text-fg-muted">
          {[produit.forme, produit.dosage].filter(Boolean).join(" · ")}
          <span aria-hidden> · </span>
          <span className="sr-only">, code </span>
          {produit.code}
        </p>
      </div>
      <div className="flex items-center justify-between gap-4 sm:justify-end">
        <Badge tone={dispo.tone} dot className="sm:w-32">
          {dispo.label}
        </Badge>
        <span className="w-28 text-right font-semibold text-fg tabular-nums">{formatFcfa(produit.prix_unitaire)}</span>
        <Button
          size="sm"
          variant="secondary"
          icon={dansPanier ? Check : Plus}
          disabled={rupture}
          onClick={() => panier.ajouter(produit)}
          aria-label={`Ajouter ${produit.designation} au panier`}
          className={cn("w-48 whitespace-nowrap", dansPanier && "border-transparent bg-accent-soft text-accent-ink hover:bg-accent-soft")}
        >
          {rupture ? "Indisponible" : dansPanier ? `Dans le panier (${dansPanier.quantite})` : "Ajouter au panier"}
        </Button>
      </div>
    </li>
  );
}

export function CataloguePage() {
  const [saisie, setSaisie] = useState("");
  const search = useValeurPosee(saisie.trim());
  const [categorie, setCategorie] = useState("");
  const filtres = { search: search || undefined, categorie: categorie || undefined };
  const requete = useQuery(catalogueQuery(filtres));
  // Toutes les catégories, lues sur le catalogue complet (mis en cache).
  const tout = useQuery(catalogueQuery({}));
  const categories = useMemo(
    () => [...new Set((tout.data?.results ?? []).map((p) => p.categorie))].sort((a, b) => a.localeCompare(b, "fr")),
    [tout.data],
  );

  return (
    <>
      <PageHeader
        title="Catalogue"
        description="Ajoutez les produits à votre panier, puis envoyez la commande depuis le panier. Les prix sont indicatifs."
      />
      <Card>
        <div className="grid gap-4 border-b border-line p-4 sm:p-5">
          <TextField
            label="Rechercher un produit"
            icon={Search}
            type="search"
            placeholder="Nom du produit, code ou catégorie"
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            className="sm:max-w-lg"
          />
          {categories.length > 1 ? (
            <Pastilles
              titre="Catégorie"
              valeur={categorie}
              onChange={setCategorie}
              options={[{ id: "", label: "Toutes" }, ...categories.map((c) => ({ id: c, label: c }))]}
            />
          ) : null}
        </div>
        <EtatListe
          requete={requete}
          chargement="Chargement du catalogue…"
          unite={["produit", "produits"]}
          icone={PackageSearch}
          vide={{ titre: "Aucun produit", texte: "Le catalogue est vide pour le moment." }}
          filtresActifs={Boolean(search || categorie)}
          onEffacerFiltres={() => {
            setSaisie("");
            setCategorie("");
          }}
        >
          {(produits) => (
            <ul className="divide-y divide-line">
              {produits.map((p) => (
                <LigneProduit key={p.id} produit={p} />
              ))}
            </ul>
          )}
        </EtatListe>
      </Card>
    </>
  );
}
