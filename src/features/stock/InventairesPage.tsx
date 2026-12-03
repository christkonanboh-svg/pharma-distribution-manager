import { useQuery } from "@tanstack/react-query";
import { Info, Search } from "lucide-react";
import { useState } from "react";
import { ApiErreur } from "@/api/client";
import { lotsQuery, useChangerStatutLot, useInventaire } from "@/api/ressources";
import type { ChangementStatutLot, Lot } from "@/api/types";
import { useMoi } from "@/app/session";
import { PageHeader } from "@/components/layout/PageHeader";
import { Annonce, useAnnonce } from "@/components/liste/Annonce";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { SelectField, TextField } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/Table";
import { aLeDroit } from "@/domain/permissions";
import { statutLot } from "@/domain/statuts";
import { cn } from "@/lib/cn";
import { formatNombre } from "@/lib/format";
import { useValeurPosee } from "@/lib/useValeurPosee";
import { NumeroLot, Peremption } from "./StockPage";

type Message = (ok: boolean, texte: string) => void;
type Vue = "compter" | "statut";

const raisonsEcart = ["Casse", "Produit abîmé", "Perte ou vol", "Erreur de comptage précédente", "Erreur de préparation", "Autre"];

/**
 * Inventaires (F-21, F-22). Deux tâches simples : compter le stock réel et corriger les écarts
 * (chaque écart devient un mouvement AJUSTEMENT, RG-06), et mettre un lot en quarantaine ou le retirer.
 */
export function InventairesPage() {
  const moi = useMoi();
  const peutAjuster = aLeDroit(moi.role, "stock.ajuster");
  const [vue, setVue] = useState<Vue>("compter");
  const { annonce, confirmer, signaler, fermer } = useAnnonce();
  const message: Message = (ok, texte) => (ok ? confirmer(texte) : signaler(texte));

  return (
    <>
      <PageHeader
        title="Inventaires"
        description="Comptez le stock réel pour corriger les écarts, ou bloquez un lot douteux."
      />
      <Annonce annonce={annonce} onClose={fermer} />

      {peutAjuster ? null : (
        <p className="mb-5 flex items-start gap-2.5 rounded-xl border border-line bg-surface px-4 py-3 text-fg-muted">
          <Info className="mt-1 size-4 shrink-0" strokeWidth={1.9} aria-hidden />
          Les inventaires sont faits par le magasin ou le pharmacien responsable. Vous voyez les lots en lecture seule.
        </p>
      )}

      <div role="group" aria-label="Tâche" className="mb-5 flex flex-wrap items-center gap-2">
        {(
          [
            ["compter", "Compter le stock"],
            ["statut", "Mettre en quarantaine ou retirer un lot"],
          ] as const
        ).map(([cle, libelle]) => (
          <button
            key={cle}
            type="button"
            aria-pressed={vue === cle}
            onClick={() => setVue(cle)}
            className={cn(
              "h-10 rounded-lg border px-4 font-semibold transition-colors",
              vue === cle ? "border-accent bg-accent text-accent-fg" : "border-line-strong bg-surface text-fg hover:border-accent",
            )}
          >
            {libelle}
          </button>
        ))}
      </div>

      {vue === "compter" ? <Comptage peutAjuster={peutAjuster} onMessage={message} /> : <Blocage peutAjuster={peutAjuster} onMessage={message} />}
    </>
  );
}

/** Lettre d'allée d'un emplacement « A-12 ». */
const allee = (l: Lot) => (l.emplacement ? (l.emplacement.split("-")[0] ?? "") : "");

/* ---------- Compter le stock ---------- */

function Comptage({ peutAjuster, onMessage }: { peutAjuster: boolean; onMessage: Message }) {
  const [recherche, setRecherche] = useState("");
  const [choixAllee, setChoixAllee] = useState("");
  const [comptes, setComptes] = useState<Record<string, string>>({});
  const [raisons, setRaisons] = useState<Record<string, string>>({});
  const liste = useQuery(lotsQuery({ search: useValeurPosee(recherche) || undefined }));
  const inventaire = useInventaire();

  const tous = (liste.data?.results ?? []).filter((l) => l.statut !== "RETIRE");
  const allees = [...new Set(tous.map(allee).filter(Boolean))].sort();
  const lots = tous.filter((l) => !choixAllee || allee(l) === choixAllee).sort((a, b) => a.emplacement.localeCompare(b.emplacement));

  // Lignes saisies : seules les cases remplies comptent.
  const saisies = Object.entries(comptes)
    .filter(([, v]) => v.trim() !== "")
    .map(([id, v]) => {
      const lot = tous.find((l) => l.id === id);
      const n = Number(v);
      return { id, lot, n, valide: Number.isInteger(n) && n >= 0, ecart: lot && Number.isInteger(n) ? n - lot.quantite_disponible : 0 };
    })
    .filter((s) => s.lot);
  const invalides = saisies.filter((s) => !s.valide).length;
  const ecarts = saisies.filter((s) => s.valide && s.ecart !== 0);
  const sansRaison = ecarts.filter((s) => !raisons[s.id]).length;
  const pret = saisies.length > 0 && invalides === 0 && sansRaison === 0;

  function enregistrer() {
    inventaire.mutate(
      { lignes: saisies.map((s) => ({ lot: s.id, quantite_comptee: s.n, motif: raisons[s.id] ?? "" })) },
      {
        onSuccess: (r) => {
          onMessage(
            true,
            `Inventaire ${r.reference} enregistré : ${r.lots_comptes} lot${r.lots_comptes > 1 ? "s" : ""} compté${r.lots_comptes > 1 ? "s" : ""}, ` +
              (r.ajustements === 0 ? "aucun écart." : `${r.ajustements} correction${r.ajustements > 1 ? "s" : ""} de stock.`),
          );
          setComptes({});
          setRaisons({});
        },
        onError: (e) => onMessage(false, e.message),
      },
    );
  }

  return (
    <>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div role="group" aria-label="Allée" className="flex flex-wrap items-center gap-2">
          <span className="mr-1 font-semibold text-fg">Allée :</span>
          {["", ...allees].map((a) => (
            <button
              key={a || "toutes"}
              type="button"
              aria-pressed={choixAllee === a}
              onClick={() => setChoixAllee(a)}
              className={cn(
                "h-10 min-w-12 rounded-lg border px-3.5 font-semibold transition-colors",
                choixAllee === a ? "border-frame bg-frame text-frame-fg" : "border-line-strong bg-surface text-fg hover:border-accent",
              )}
            >
              {a ? <span className="font-mono">{a}</span> : "Toutes"}
            </button>
          ))}
        </div>
        <TextField
          label="Rechercher un lot"
          labelHidden
          type="search"
          icon={Search}
          placeholder="Lot, produit…"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          className="lg:ml-auto lg:w-72"
        />
      </div>

      <Card>
        {liste.isPending ? (
          <div className="flex items-center gap-2 px-5 py-10 text-fg-muted">
            <Spinner />
            Chargement des lots…
          </div>
        ) : lots.length === 0 ? (
          <p className="px-5 py-8 text-fg-muted">Aucun lot à compter ici.</p>
        ) : (
          <Table>
            <caption className="sr-only">Lots à compter</caption>
            <THead>
              <Tr>
                <Th>Produit et lot</Th>
                <Th className="hidden xl:table-cell">Emplacement</Th>
                <Th numeric>Selon le logiciel</Th>
                <Th className="w-36">Compté</Th>
                <Th>Écart</Th>
                <Th className="w-64">Raison de l’écart</Th>
              </Tr>
            </THead>
            <TBody>
              {lots.map((l) => {
                const valeur = comptes[l.id] ?? "";
                const n = Number(valeur);
                const rempli = valeur.trim() !== "";
                const valide = rempli && Number.isInteger(n) && n >= 0;
                const ecart = valide ? n - l.quantite_disponible : 0;
                return (
                  <Tr key={l.id} className={cn(valide && "bg-accent-soft/50")}>
                    <Td>
                      <span className="font-semibold text-fg">{l.produit_designation}</span>
                      <span className="block text-sm text-fg-muted">
                        Lot <NumeroLot>{l.numero_lot}</NumeroLot>
                        {l.statut === "DISPONIBLE" ? null : ` · ${statutLot[l.statut].label}`}
                      </span>
                      <span className="block text-sm text-fg-muted xl:hidden">Emplacement : {l.emplacement || "non renseigné"}</span>
                    </Td>
                    <Td className="hidden font-mono xl:table-cell">{l.emplacement || "—"}</Td>
                    <Td numeric className="font-bold">
                      {formatNombre(l.quantite_disponible)}
                    </Td>
                    <Td>
                      <TextField
                        label={`Quantité comptée pour le lot ${l.numero_lot}`}
                        labelHidden
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="—"
                        disabled={!peutAjuster}
                        value={valeur}
                        error={rempli && !valide ? "Nombre entier" : undefined}
                        onChange={(e) => setComptes((c) => ({ ...c, [l.id]: e.target.value.replace(/\s/g, "") }))}
                      />
                    </Td>
                    <Td>
                      {!valide ? (
                        <span className="whitespace-nowrap text-fg-subtle">À compter</span>
                      ) : ecart === 0 ? (
                        <Badge tone="green" dot>
                          Juste
                        </Badge>
                      ) : ecart < 0 ? (
                        <Badge tone="rose" dot>
                          {formatNombre(-ecart)} en moins
                        </Badge>
                      ) : (
                        <Badge tone="amber" dot>
                          {formatNombre(ecart)} en plus
                        </Badge>
                      )}
                    </Td>
                    <Td>
                      {valide && ecart !== 0 ? (
                        <SelectField
                          label={`Raison de l’écart pour le lot ${l.numero_lot}`}
                          labelHidden
                          value={raisons[l.id] ?? ""}
                          error={raisons[l.id] ? undefined : "À choisir"}
                          onChange={(e) => setRaisons((r) => ({ ...r, [l.id]: e.target.value }))}
                        >
                          <option value="" disabled>
                            Choisir une raison
                          </option>
                          {raisonsEcart.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </SelectField>
                      ) : (
                        <span className="text-fg-subtle">—</span>
                      )}
                    </Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>

      {peutAjuster ? (
        <div className="sticky bottom-0 z-20 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-strong bg-surface px-5 py-3 shadow-pop">
          <p className="text-fg">
            <span className="font-bold tabular-nums">{saisies.length}</span> lot{saisies.length > 1 ? "s" : ""} compté{saisies.length > 1 ? "s" : ""}
            {" · "}
            <span className="font-bold tabular-nums">{ecarts.length}</span> écart{ecarts.length > 1 ? "s" : ""}
            {sansRaison > 0 ? <span className="t-rose text-tone-ink"> · {sansRaison} raison{sansRaison > 1 ? "s" : ""} à choisir</span> : null}
          </p>
          <div className="flex gap-2">
            <Button
              disabled={saisies.length === 0 || inventaire.isPending}
              onClick={() => {
                setComptes({});
                setRaisons({});
              }}
            >
              Effacer la saisie
            </Button>
            <Button variant="primary" disabled={!pret} loading={inventaire.isPending} onClick={enregistrer}>
              Enregistrer l’inventaire
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}

/* ---------- Quarantaine et retrait ---------- */

type Demande = { lot: Lot; statut: ChangementStatutLot["statut"] };

const actions: Record<ChangementStatutLot["statut"], { bouton: string; titre: string; texte: string; raisons: string[] }> = {
  QUARANTAINE: {
    bouton: "Mettre en quarantaine",
    titre: "Mettre en quarantaine",
    texte: "Le lot reste en stock mais ne peut plus être vendu, jusqu’à sa remise en vente.",
    raisons: ["Emballage abîmé", "Doute sur la qualité", "Température non respectée", "Attente d’un contrôle", "Autre"],
  },
  DISPONIBLE: {
    bouton: "Remettre en vente",
    titre: "Remettre en vente",
    texte: "Le lot redevient disponible pour les commandes.",
    raisons: ["Contrôle qualité conforme", "Erreur de blocage", "Autre"],
  },
  RETIRE: {
    bouton: "Retirer du stock",
    titre: "Retirer du stock",
    texte: "Toute la quantité restante sort du stock. Ce choix est définitif.",
    raisons: ["Périmé", "Endommagé", "Rappel du fabricant", "Non conforme", "Autre"],
  },
};

function Blocage({ peutAjuster, onMessage }: { peutAjuster: boolean; onMessage: Message }) {
  const [recherche, setRecherche] = useState("");
  const [demande, setDemande] = useState<Demande | null>(null);
  const liste = useQuery(lotsQuery({ search: useValeurPosee(recherche) || undefined }));
  const lots = (liste.data?.results ?? []).filter((l) => l.statut !== "RETIRE");

  return (
    <>

      <TextField
        label="Rechercher un lot"
        labelHidden
        type="search"
        icon={Search}
        placeholder="Lot, produit, fournisseur…"
        value={recherche}
        onChange={(e) => setRecherche(e.target.value)}
        className="mb-4 lg:w-96"
      />

      <Card>
        {liste.isPending ? (
          <div className="flex items-center gap-2 px-5 py-10 text-fg-muted">
            <Spinner />
            Chargement des lots…
          </div>
        ) : lots.length === 0 ? (
          <p className="px-5 py-8 text-fg-muted">Aucun lot trouvé.</p>
        ) : (
          <Table>
            <caption className="sr-only">Lots en stock</caption>
            <THead>
              <Tr>
                <Th>Produit et lot</Th>
                <Th numeric>Restant</Th>
                <Th>Péremption</Th>
                <Th>Statut</Th>
                {peutAjuster ? <Th>Que faire ?</Th> : null}
              </Tr>
            </THead>
            <TBody>
              {lots.map((l) => {
                const possibles: ChangementStatutLot["statut"][] =
                  l.statut === "DISPONIBLE" ? ["QUARANTAINE", "RETIRE"] : l.statut === "QUARANTAINE" ? ["DISPONIBLE", "RETIRE"] : ["RETIRE"];
                return (
                  <Tr key={l.id}>
                    <Td>
                      <span className="font-semibold text-fg">{l.produit_designation}</span>
                      <span className="block text-sm text-fg-muted">
                        Lot <NumeroLot>{l.numero_lot}</NumeroLot> · {l.emplacement || "sans emplacement"}
                      </span>
                    </Td>
                    <Td numeric className="font-bold">
                      {formatNombre(l.quantite_disponible)}
                    </Td>
                    <Td>
                      <Peremption date={l.date_peremption} />
                    </Td>
                    <Td>
                      <Badge tone={statutLot[l.statut].tone} dot>
                        {statutLot[l.statut].label}
                      </Badge>
                    </Td>
                    {peutAjuster ? (
                      <Td>
                        <div className="flex flex-wrap gap-2">
                          {possibles.map((s) => (
                            <Button key={s} size="sm" variant={s === "RETIRE" ? "danger" : "secondary"} onClick={() => setDemande({ lot: l, statut: s })}>
                              {actions[s].bouton}
                            </Button>
                          ))}
                        </div>
                      </Td>
                    ) : null}
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>

      {demande ? (
        <DialogueStatut
          key={demande.lot.id + demande.statut}
          demande={demande}
          onClose={() => setDemande(null)}
          onDone={(texte) => {
            setDemande(null);
            onMessage(true, texte);
          }}
        />
      ) : null}
    </>
  );
}

function DialogueStatut({ demande, onClose, onDone }: { demande: Demande; onClose: () => void; onDone: (texte: string) => void }) {
  const { lot, statut } = demande;
  const a = actions[statut];
  const [raison, setRaison] = useState("");
  const [precision, setPrecision] = useState("");
  const [erreur, setErreur] = useState<string | undefined>();
  const changer = useChangerStatutLot();

  function valider() {
    if (!raison) return setErreur("Choisissez une raison.");
    if (raison === "Autre" && precision.trim().length < 3) return setErreur("Précisez la raison.");
    const motif = precision.trim() ? `${raison} : ${precision.trim()}` : raison;
    changer.mutate(
      { id: lot.id, statut, motif },
      {
        onSuccess: (l) =>
          onDone(
            statut === "RETIRE"
              ? `Lot ${l.numero_lot} retiré du stock.`
              : statut === "QUARANTAINE"
                ? `Lot ${l.numero_lot} mis en quarantaine.`
                : `Lot ${l.numero_lot} remis en vente.`,
          ),
        onError: (e) => setErreur(e instanceof ApiErreur ? (e.champs.motif ?? e.message) : e.message),
      },
    );
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={`${a.titre} : lot ${lot.numero_lot}`}
      description={`${lot.produit_designation} · ${formatNombre(lot.quantite_disponible)} unités. ${a.texte}`}
      footer={
        <>
          <Button onClick={onClose} disabled={changer.isPending}>
            Annuler
          </Button>
          <Button variant={statut === "RETIRE" ? "danger" : "primary"} loading={changer.isPending} onClick={valider}>
            {a.bouton}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <SelectField
          label="Raison"
          required
          value={raison}
          error={erreur && !raison ? erreur : undefined}
          onChange={(e) => {
            setRaison(e.target.value);
            setErreur(undefined);
          }}
        >
          <option value="" disabled>
            Choisir une raison
          </option>
          {a.raisons.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Précision"
          required={raison === "Autre"}
          hint={raison === "Autre" ? undefined : "Facultatif : un détail utile pour plus tard."}
          autoComplete="off"
          value={precision}
          error={erreur && raison ? erreur : undefined}
          onChange={(e) => {
            setPrecision(e.target.value);
            setErreur(undefined);
          }}
        />
      </div>
    </Dialog>
  );
}
