import { useState } from "react";
import { ApiErreur } from "@/api/client";

type Erreurs<S> = Partial<Record<keyof S, string>>;

/**
 * État d'un formulaire de saisie : valeurs, erreurs par champ (du client ou
 * renvoyées par le serveur) et erreur globale. `champ(cle)` donne les props à
 * étaler sur un TextField ou un SelectField.
 */
export function useFormulaire<S extends { [K in keyof S]: string }>(initiales: () => S) {
  const [saisie, setSaisie] = useState<S>(initiales);
  const [erreurs, setErreurs] = useState<Erreurs<S>>({});
  const [erreurGlobale, setErreurGlobale] = useState<string | null>(null);

  function champ<K extends keyof S>(cle: K) {
    return {
      value: saisie[cle],
      error: erreurs[cle],
      onChange: (e: { target: { value: string } }) => {
        setSaisie((s) => ({ ...s, [cle]: e.target.value }));
        // L'erreur d'un champ disparaît dès qu'on le corrige.
        if (erreurs[cle]) setErreurs((er) => ({ ...er, [cle]: undefined }));
      },
    };
  }

  /** Valide avant envoi ; renvoie vrai si la saisie peut partir au serveur. */
  function valider(regles: (s: S) => Erreurs<S>): boolean {
    const trouvees = regles(saisie);
    setErreurs(trouvees);
    setErreurGlobale(null);
    return Object.keys(trouvees).length === 0;
  }

  /** Répartit une erreur du serveur entre les champs, ou l'affiche en tête. */
  function surEchec(e: unknown) {
    if (e instanceof ApiErreur && Object.keys(e.champs).length > 0) {
      setErreurs(e.champs as Erreurs<S>);
      setErreurGlobale(null);
    } else {
      setErreurGlobale(e instanceof Error ? e.message : "Enregistrement impossible.");
    }
  }

  return { saisie, setSaisie, erreurs, erreurGlobale, champ, valider, surEchec };
}
