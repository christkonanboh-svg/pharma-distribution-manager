import { useEffect, useState } from "react";

/** Attend que la saisie se calme avant de lancer la recherche. */
export function useValeurPosee<T>(valeur: T, delai = 250): T {
  const [posee, setPosee] = useState(valeur);
  useEffect(() => {
    const t = window.setTimeout(() => setPosee(valeur), delai);
    return () => window.clearTimeout(t);
  }, [valeur, delai]);
  return posee;
}
