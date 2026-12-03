import { useQuery } from "@tanstack/react-query";
import { Info, PackageCheck } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { fournisseurs, lotsQuery, produits, useReceptionner } from "@/api/ressources";
import { useMoi } from "@/app/session";
import { PageHeader } from "@/components/layout/PageHeader";
import { Annonce, ErreurFormulaire, useAnnonce } from "@/components/liste/Annonce";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { SelectField, TextField } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { Switch } from "@/components/ui/Switch";
import { aLeDroit } from "@/domain/permissions";
import { statutLot } from "@/domain/statuts";
import { validerReception, type SaisieReception } from "@/domain/validationReferentiels";
import { formatDateHeure, formatNombre } from "@/lib/format";
import { useFormulaire } from "@/lib/useFormulaire";
import { NumeroLot } from "./StockPage";

const vide: SaisieReception = {
  produit: "",
  fournisseur: "",
  numero_lot: "",
  date_fabrication: "",
  date_peremption: "",
  quantite_recue: "",
  emplacement: "",
};

/** Réception d'un lot fournisseur (F-15) : tout lot entre avec son numéro et sa péremption (RG-09). */
export function ReceptionPage() {
  const moi = useMoi();
  const peutReceptionner = aLeDroit(moi.role, "stock.receptionner");
  const { annonce, confirmer, fermer } = useAnnonce();
  // Changer la clé remet le formulaire à zéro après chaque réception.
  const [tour, setTour] = useState(0);

  return (
    <>
      <PageHeader title="Réception" description="Enregistrez chaque lot livré par un fournisseur, tel qu’il est imprimé sur la boîte." />
      <Annonce annonce={annonce} onClose={fermer} />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <Card>
          <CardHeader title="Lot reçu" description="Les champs marqués d’un astérisque sont obligatoires." />
          {peutReceptionner ? (
            <FormulaireReception
              key={tour}
              onRecu={(texte) => {
                confirmer(texte);
                setTour((t) => t + 1);
              }}
            />
          ) : (
            <div className="flex items-start gap-2.5 px-5 py-4 text-[15px] text-fg-muted">
              <Info className="mt-px size-4 shrink-0" strokeWidth={1.75} aria-hidden />
              La réception est faite par le magasin ou le pharmacien responsable. Vous voyez les dernières entrées en lecture seule.
            </div>
          )}
        </Card>

        <ReceptionsRecentes />
      </div>
    </>
  );
}

function FormulaireReception({ onRecu }: { onRecu: (message: string) => void }) {
  const formId = useId();
  const [quarantaine, setQuarantaine] = useState(false);
  const { saisie, erreurGlobale, champ, valider, surEchec } = useFormulaire(() => vide);
  const listeProduits = useQuery(produits.liste({ actif: "true" })).data?.results ?? [];
  const listeFournisseurs = useQuery(fournisseurs.liste({ actif: "true" })).data?.results ?? [];
  const receptionner = useReceptionner();

  function envoyer(e: FormEvent) {
    e.preventDefault();
    if (!valider((s) => validerReception(s))) return;
    receptionner.mutate(
      {
        produit: saisie.produit,
        fournisseur: saisie.fournisseur,
        numero_lot: saisie.numero_lot.trim().toUpperCase(),
        date_fabrication: saisie.date_fabrication || null,
        date_peremption: saisie.date_peremption,
        quantite_recue: Number(saisie.quantite_recue),
        emplacement: saisie.emplacement.trim().toUpperCase(),
        quarantaine,
      },
      {
        onSuccess: (lot) =>
          onRecu(
            `Lot ${lot.numero_lot} reçu : ${formatNombre(lot.quantite_recue)} unités de ${lot.produit_designation}` +
              (lot.statut === "QUARANTAINE" ? ", en quarantaine." : "."),
          ),
        onError: surEchec,
      },
    );
  }

  return (
    <form id={formId} onSubmit={envoyer} noValidate className="grid gap-4 px-5 py-4">
      <ErreurFormulaire message={erreurGlobale} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Produit" required {...champ("produit")}>
          <option value="" disabled>
            Choisir le produit
          </option>
          {listeProduits.map((p) => (
            <option key={p.id} value={p.id}>
              {p.designation} ({p.code})
            </option>
          ))}
        </SelectField>
        <SelectField label="Fournisseur" required {...champ("fournisseur")}>
          <option value="" disabled>
            Choisir le fournisseur
          </option>
          {listeFournisseurs.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nom}
            </option>
          ))}
        </SelectField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Numéro de lot"
          required
          autoComplete="off"
          spellCheck={false}
          className="[&_input]:font-mono"
          hint="Tel qu’imprimé sur le conditionnement."
          {...champ("numero_lot")}
        />
        <TextField label="Quantité reçue" required inputMode="numeric" hint="En unités de vente." {...champ("quantite_recue")} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Date de péremption" type="date" required {...champ("date_peremption")} />
        <TextField label="Date de fabrication" type="date" {...champ("date_fabrication")} />
        <TextField label="Emplacement" autoComplete="off" placeholder="A-12" hint="Allée et casier." {...champ("emplacement")} />
      </div>
      <div className="rounded-md border border-line px-3 py-3">
        <Switch
          checked={quarantaine}
          onChange={setQuarantaine}
          label="Mettre en quarantaine"
          description="Le lot reste hors du stock vendable jusqu’à sa libération par le pharmacien."
        />
      </div>
      <div className="flex justify-end">
        <Button type="submit" variant="primary" icon={PackageCheck} loading={receptionner.isPending}>
          Enregistrer la réception
        </Button>
      </div>
    </form>
  );
}

function ReceptionsRecentes() {
  const recentes = useQuery(lotsQuery({ ordering: "-date_reception", page_size: "6" }));
  return (
    <Card>
      <CardHeader title="Derniers lots reçus" description="Les six dernières entrées en stock." />
      {recentes.isPending ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-fg-muted">
          <Spinner />
          Chargement…
        </div>
      ) : recentes.isError ? (
        <p className="px-5 py-4 text-sm text-fg-muted">{recentes.error.message}</p>
      ) : recentes.data.results.length === 0 ? (
        <EmptyState icon={PackageCheck} title="Aucune réception">
          Les lots reçus apparaîtront ici.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line">
          {recentes.data.results.map((l) => (
            <li key={l.id} className="grid gap-0.5 px-5 py-3">
              <div className="flex items-center justify-between gap-3">
                <NumeroLot>{l.numero_lot}</NumeroLot>
                {l.statut === "DISPONIBLE" ? (
                  <span className="tabular-nums text-fg-muted">{formatNombre(l.quantite_recue)} unités</span>
                ) : (
                  <Badge tone={statutLot[l.statut].tone}>{statutLot[l.statut].label}</Badge>
                )}
              </div>
              <p className="truncate font-semibold text-fg">{l.produit_designation}</p>
              <p className="text-sm text-fg-muted">
                {l.fournisseur_nom} · {formatDateHeure(l.date_reception)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
