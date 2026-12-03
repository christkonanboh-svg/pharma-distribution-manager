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

async function demarrer() {
  // Pas de back pour l'instant : le faux serveur (MSW) répond à toutes les requêtes /api.
  // Chargé à part, il pourra être retiré sans toucher au reste du code.
  const { demarrerFauxServeur } = await import("./mocks/navigateur");
  await demarrerFauxServeur();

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
