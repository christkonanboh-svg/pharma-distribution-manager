import "@fontsource-variable/source-sans-3/index.css";
import "@fontsource-variable/atkinson-hyperlegible-mono/index.css";
import "./styles/index.css";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ApiErreur, EVENEMENT_SESSION_EXPIREE } from "./api/client";
import { creerRouteur } from "./app/router";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Inutile de réessayer un refus (droits, validation, session) : seulement les pannes.
      retry: (tentatives, erreur) =>
        !(erreur instanceof ApiErreur && erreur.status >= 400 && erreur.status < 500) && tentatives < 2,
    },
  },
});

const router = creerRouteur(queryClient);

// Jeton refusé par le serveur : la garde renvoie vers la connexion.
window.addEventListener(EVENEMENT_SESSION_EXPIREE, () => {
  queryClient.clear();
  void router.invalidate();
});

async function desactiverFauxServeur() {
  if (!("serviceWorker" in navigator)) return;
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      registrations
        .filter((registration) => registration.active?.scriptURL.includes("mockServiceWorker.js"))
        .map((registration) => registration.unregister()),
    );
  } catch {
    // Le nettoyage du service worker ne doit jamais empêcher l'application de démarrer.
  }
}

async function demarrer() {
  // Par défaut, le frontend parle à l'API Django (proxy Vite /api → 127.0.0.1:8001).
  // `VITE_MSW=true` réactive le faux serveur pour une démo sans backend.
  if (import.meta.env.VITE_MSW === "true") {
    const { demarrerFauxServeur } = await import("./mocks/navigateur");
    await demarrerFauxServeur();
  } else {
    await desactiverFauxServeur();
  }

  const root = document.getElementById("root");
  if (!root) throw new Error("Élément #root introuvable");

  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );
}

void demarrer();
