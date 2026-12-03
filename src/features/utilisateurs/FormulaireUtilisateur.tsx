import { useId, type FormEvent } from "react";
import type { Utilisateur } from "@/api/types";
import { useCreerUtilisateur, useModifierUtilisateur } from "@/api/utilisateurs";
import { ErreurFormulaire } from "@/components/liste/Annonce";
import { PiedFiche } from "@/components/liste/PiedFiche";
import { Sheet } from "@/components/ui/Dialog";
import { SelectField, TextField } from "@/components/ui/Field";
import { estRole, role as roleInfo, roles } from "@/domain/roles";
import { validerUtilisateur, type SaisieUtilisateur } from "@/domain/validationUtilisateur";
import { useFormulaire } from "@/lib/useFormulaire";

export type Edition = { mode: "creation" } | { mode: "modification"; utilisateur: Utilisateur };

interface Props {
  edition: Edition | null;
  /** Compte connecté : il ne peut pas changer son propre rôle. */
  moiId: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/** Fiche latérale de création ou de modification d'un compte (F-02, F-03). */
export function FormulaireUtilisateur({ edition, moiId, onClose, onSaved }: Props) {
  const titre = edition?.mode === "modification" ? "Modifier le compte" : "Créer un compte";
  return (
    <Sheet
      open={edition !== null}
      onClose={onClose}
      title={titre}
      bodyClassName="flex flex-col"
      description={
        edition?.mode === "modification"
          ? `Compte ${edition.utilisateur.identifiant}`
          : "Le compte est actif dès sa création."
      }
    >
      {edition ? (
        <Contenu
          // Une nouvelle clé remet le formulaire à zéro à chaque ouverture.
          key={edition.mode === "modification" ? edition.utilisateur.id : "creation"}
          edition={edition}
          moiId={moiId}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </Sheet>
  );
}

/** Saisie complète : le mot de passe reste vide en modification. */
type Saisie = Required<SaisieUtilisateur>;

function valeursInitiales(edition: Edition): Saisie {
  if (edition.mode === "creation") {
    return { nom: "", identifiant: "", email: "", role: "", fonction: "", mot_de_passe: "" };
  }
  const u = edition.utilisateur;
  return { nom: u.nom, identifiant: u.identifiant, email: u.email, role: u.role, fonction: u.fonction, mot_de_passe: "" };
}

function Contenu({ edition, moiId, onClose, onSaved }: Props & { edition: Edition }) {
  const formId = useId();
  const creation = edition.mode === "creation";
  const soiMeme = edition.mode === "modification" && edition.utilisateur.id === moiId;
  const { saisie, erreurGlobale, champ, valider, surEchec } = useFormulaire<Saisie>(() => valeursInitiales(edition));

  const creer = useCreerUtilisateur();
  const modifier = useModifierUtilisateur();
  const enCours = creer.isPending || modifier.isPending;

  function envoyer(e: FormEvent) {
    e.preventDefault();
    if (!valider((s) => validerUtilisateur(s, edition.mode)) || !estRole(saisie.role)) return;

    if (edition.mode === "creation") {
      creer.mutate(
        {
          nom: saisie.nom.trim(),
          identifiant: saisie.identifiant.trim(),
          email: saisie.email.trim(),
          role: saisie.role,
          fonction: saisie.fonction.trim(),
          mot_de_passe: saisie.mot_de_passe,
        },
        { onSuccess: (u) => onSaved(`Compte de ${u.nom} créé.`), onError: surEchec },
      );
    } else {
      modifier.mutate(
        {
          id: edition.utilisateur.id,
          nom: saisie.nom.trim(),
          email: saisie.email.trim(),
          role: saisie.role,
          fonction: saisie.fonction.trim(),
        },
        { onSuccess: (u) => onSaved(`Compte de ${u.nom} mis à jour.`), onError: surEchec },
      );
    }
  }

  const roleChoisi = estRole(saisie.role) ? saisie.role : null;

  return (
    <>
      <form id={formId} onSubmit={envoyer} noValidate className="mb-6 grid gap-4 pt-1">
        <ErreurFormulaire message={erreurGlobale} />

        <TextField label="Nom complet" required autoComplete="off" {...champ("nom")} />
        <TextField
          label="Identifiant"
          required={creation}
          disabled={!creation}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          hint={creation ? "Sert à la connexion, ex. a.konan." : "L’identifiant ne change pas."}
          {...champ("identifiant")}
        />
        <TextField label="Adresse e-mail" type="email" required autoComplete="off" {...champ("email")} />
        <SelectField
          label="Rôle"
          required
          disabled={soiMeme}
          hint={soiMeme ? "Vous ne pouvez pas changer votre propre rôle." : roleChoisi ? roleInfo[roleChoisi].detail : undefined}
          {...champ("role")}
        >
          <option value="" disabled>
            Choisir un rôle
          </option>
          {roles.map((r) => (
            <option key={r} value={r}>
              {roleInfo[r].label}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Fonction"
          autoComplete="off"
          hint="Intitulé affiché sous le nom, ex. Préparatrice. Facultatif."
          {...champ("fonction")}
        />
        {creation ? (
          <TextField
            label="Mot de passe provisoire"
            type="password"
            required
            autoComplete="new-password"
            hint="8 caractères au moins, à transmettre à la personne."
            {...champ("mot_de_passe")}
          />
        ) : null}
      </form>

      <PiedFiche
        formId={formId}
        enCours={enCours}
        onClose={onClose}
        libelle={creation ? "Créer le compte" : "Enregistrer"}
      />
    </>
  );
}
