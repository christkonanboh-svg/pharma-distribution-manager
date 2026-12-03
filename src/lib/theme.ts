import { useSyncExternalStore } from "react";
import { readStorage, writeStorage } from "./storage";

export type ThemePreference = "light" | "dark" | "system";
const KEY = "dpci-theme";
const listeners = new Set<() => void>();
const media = window.matchMedia("(prefers-color-scheme: dark)");

function preference(): ThemePreference {
  const v = readStorage(KEY);
  return v === "light" || v === "dark" ? v : "system";
}

function apply() {
  const p = preference();
  const resolved = p === "system" ? (media.matches ? "dark" : "light") : p;
  const root = document.documentElement;
  // Coupe les transitions le temps du changement, sinon chaque élément change de couleur à son rythme.
  root.setAttribute("data-theme-switching", "");
  root.dataset.theme = resolved;
  void root.offsetHeight;
  requestAnimationFrame(() => root.removeAttribute("data-theme-switching"));
  listeners.forEach((l) => l());
}

// En mode « système », on suit les changements du système en direct.
media.addEventListener("change", () => {
  if (preference() === "system") apply();
});

export function setThemePreference(p: ThemePreference) {
  writeStorage(KEY, p);
  // Fondu enchaîné entre l'ancien et le nouveau thème quand le navigateur sait le faire.
  const doc = document as Document & { startViewTransition?: (maj: () => void) => unknown };
  const calme = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (doc.startViewTransition && !calme) doc.startViewTransition(apply);
  else apply();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, preference, () => "system" as const);
}

/** Thème réellement affiché (clair ou sombre), une fois la préférence « système » résolue. */
function resolu(): "light" | "dark" {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function useThemeResolu(): "light" | "dark" {
  return useSyncExternalStore(subscribe, resolu, () => "light" as const);
}
