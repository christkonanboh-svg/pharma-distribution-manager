/** localStorage peut être indisponible (navigation privée, stockage bloqué) : on ne plante jamais. */
export function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* préférence non mémorisée, sans conséquence */
  }
}
