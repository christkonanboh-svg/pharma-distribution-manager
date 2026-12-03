import { useQuery } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { ApiErreur } from "@/api/client";
import { useEnregistrerCommande, verifierDisponibilite } from "@/api/commandes";
import { clients, produits } from "@/api/ressources";
import type { Commande } from "@/api/types";
import { ErreurFormulaire } from "@/components/liste/Annonce";
import { PiedFiche } from "@/components/liste/PiedFiche";
import { Button } from "@/components/ui/Button";
import { SelectField, TextField } from "@/components/ui/Field";
import { IconButton } from "@/components/ui/IconButton";
import { aDesErreurs, validerCommande, type ErreursCommande, type SaisieLigne } from "@/domain/commandes";
import { formatFcfa, formatNombre } from "@/lib/format";
import { useValeurPosee } from "@/lib/useValeurPosee";

interface Ligne extends SaisieLigne {
  cle: number;
}

interface Props {
  /** Brouillon à modifier ; absent pour une nouvelle commande. */
  commande?: Commande;
  onClose: () => void;
  onSaved: (commande: Commande, creation: boolean) => void;
}

/** Saisie d'une commande en brouillon (F-09) avec la disponibilité ligne par ligne (F-10). */
export function FormulaireCommande({ commande, onClose, onSaved }: Props) {
  const formId = useId();
  const prochaineCle = useRef(1);
  const nouvelleLigne = (produit = "", quantite = ""): Ligne => ({ cle: prochaineCle.current++, produit, quantite });

  const [client, setClient] = useState(commande?.client ?? "");
  const [remarques, setRemarques] = useState(commande?.remarques ?? "");
  const [lignes, setLignes] = useState<Ligne[]>(() =>
    commande ? commande.lignes.map((l) => nouvelleLigne(l.produit, String(l.quantite_demandee))) : [nouvelleLigne()],
  );
  const [erreurs, setErreurs] = useState<ErreursCommande>({});
  const [erreurGlobale, setErreurGlobale] = useState<string | null>(null);

  const listeClients = useQuery(clients.liste({ actif: "true" })).data?.results ?? [];
  const listeProduits = useQuery(produits.liste({ actif: "true" })).data?.results ?? [];
  const enregistrer = useEnregistrerCommande();

  // Disponibilité recalculée quand la saisie se calme.
  const aVerifier = useValeurPosee(
    lignes.filter((l) => l.produit).map((l) => ({ produit: l.produit, quantite_demandee: Number(l.quantite) || 0 })),
    300,
  );
  const disponibilite = useQuery({
    queryKey: ["disponibilite", aVerifier],
    queryFn: ({ signal }) => verifierDisponibilite(aVerifier, signal),
    enabled: aVerifier.length > 0,
    placeholderData: (precedent) => precedent,
  });
  const disponible = (produit: string) => disponibilite.data?.find((d) => d.produit === produit)?.disponible;

  const prix = (produit: string) => listeProduits.find((p) => p.id === produit)?.prix_unitaire ?? 0;
  const montant = lignes.reduce((t, l) => t + prix(l.produit) * (Number(l.quantite) || 0), 0);

  function changerLigne(cle: number, champ: keyof SaisieLigne, valeur: string) {
    setLignes((ls) => ls.map((l) => (l.cle === cle ? { ...l, [champ]: valeur } : l)));
    if (erreurs.parLigne || erreurs.lignes) setErreurs((e) => ({ ...e, parLigne: undefined, lignes: undefined }));
  }

  function envoyer(e: FormEvent) {
    e.preventDefault();
    const trouvees = validerCommande(client, lignes);
    setErreurs(trouvees);
    setErreurGlobale(null);
    if (aDesErreurs(trouvees)) return;
    enregistrer.mutate(
      {
        id: commande?.id,
        client,
        remarques: remarques.trim(),
        lignes: lignes.map((l) => ({ produit: l.produit, quantite_demandee: Number(l.quantite) })),
      },
      {
        onSuccess: (c) => onSaved(c, !commande),
        onError: (err) => {
          if (err instanceof ApiErreur && Object.keys(err.champs).length > 0) {
            setErreurs({ client: err.champs.client, lignes: err.champs.lignes });
          } else {
            setErreurGlobale(err.message);
          }
        },
      },
    );
  }

  return (
    <>
      <form id={formId} onSubmit={envoyer} noValidate className="mb-6 grid gap-5 pt-1">
        <ErreurFormulaire message={erreurGlobale} />

        <SelectField
          label="Client"
          required
          value={client}
          error={erreurs.client}
          onChange={(e) => {
            setClient(e.target.value);
            setErreurs((er) => ({ ...er, client: undefined }));
          }}
        >
          <option value="" disabled>
            Choisir le client
          </option>
          {listeClients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nom} ({c.code})
            </option>
          ))}
        </SelectField>

        <fieldset className="grid gap-3">
          <legend className="mb-2 text-sm font-medium text-fg">Produits commandés</legend>
          {lignes.map((l, i) => {
            const dispo = l.produit ? disponible(l.produit) : undefined;
            const quantite = Number(l.quantite) || 0;
            const manque = dispo !== undefined && quantite > dispo;
            const erreur = erreurs.parLigne?.[i];
            return (
              <div key={l.cle} className="grid gap-1.5 rounded-md border border-line p-3">
                <div className="grid grid-cols-[minmax(0,1fr)_6.5rem_auto] items-start gap-2">
                  <SelectField
                    label={`Produit de la ligne ${i + 1}`}
                    labelHidden
                    value={l.produit}
                    onChange={(e) => changerLigne(l.cle, "produit", e.target.value)}
                  >
                    <option value="" disabled>
                      Choisir un produit
                    </option>
                    {listeProduits.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.designation}
                      </option>
                    ))}
                  </SelectField>
                  <TextField
                    label={`Quantité de la ligne ${i + 1}`}
                    labelHidden
                    inputMode="numeric"
                    placeholder="Qté"
                    value={l.quantite}
                    onChange={(e) => changerLigne(l.cle, "quantite", e.target.value)}
                  />
                  <IconButton
                    icon={Trash2}
                    label={`Retirer la ligne ${i + 1}`}
                    disabled={lignes.length === 1}
                    onClick={() => setLignes((ls) => ls.filter((x) => x.cle !== l.cle))}
                  />
                </div>
                <div className="flex min-h-4 flex-wrap items-baseline justify-between gap-x-3 text-xs">
                  {erreur ? (
                    <p className="text-sm text-[#be123c] dark:text-[#fda4af]">{erreur}</p>
                  ) : !l.produit ? (
                    <span />
                  ) : dispo === undefined ? (
                    <p className="text-fg-subtle">Vérification du stock…</p>
                  ) : manque ? (
                    <p className="t-amber text-tone-ink">
                      Stock insuffisant : {formatNombre(dispo)} disponibles, reliquat de {formatNombre(quantite - dispo)}.
                    </p>
                  ) : (
                    <p className="text-fg-subtle">{formatNombre(dispo)} disponibles</p>
                  )}
                  {l.produit && quantite > 0 ? (
                    <p className="text-fg-muted tabular-nums">{formatFcfa(prix(l.produit) * quantite)}</p>
                  ) : null}
                </div>
              </div>
            );
          })}
          {erreurs.lignes ? <p className="text-sm text-[#be123c] dark:text-[#fda4af]">{erreurs.lignes}</p> : null}
          <div>
            <Button size="sm" icon={Plus} onClick={() => setLignes((ls) => [...ls, nouvelleLigne()])}>
              Ajouter un produit
            </Button>
          </div>
        </fieldset>

        <TextField
          label="Remarques"
          autoComplete="off"
          hint="Consignes de livraison, facultatif."
          value={remarques}
          onChange={(e) => setRemarques(e.target.value)}
        />

        <div className="grid gap-1 border-t border-line pt-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-fg-muted">Montant estimé</span>
            <span className="text-base font-semibold text-fg tabular-nums">{formatFcfa(montant)}</span>
          </div>
          <p className="text-xs text-fg-subtle">Le brouillon ne réserve aucun stock : la réservation se fait à la validation.</p>
        </div>
      </form>
      <PiedFiche
        formId={formId}
        enCours={enregistrer.isPending}
        onClose={onClose}
        libelle={commande ? "Enregistrer" : "Enregistrer le brouillon"}
      />
    </>
  );
}
