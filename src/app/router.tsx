import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  redirect,
  type RouteComponent,
} from "@tanstack/react-router";
import { chargerSession } from "@/api/auth";
import { AppShell, PANNEAU_DEFILANT } from "@/components/layout/AppShell";
import { ecranDAccueil, peutOuvrir } from "@/domain/permissions";
import { ConnexionPage } from "@/features/auth/ConnexionPage";
import { AccesRefuse, ErreurPage } from "@/features/auth/ErreurPage";
import { NotFoundPage } from "@/features/NotFoundPage";
import { PlaceholderPage } from "@/features/placeholder/PlaceholderPage";
import { allEntries } from "./navigation";

interface ContexteRouteur {
  queryClient: QueryClient;
}

const rootRoute = createRootRouteWithContext<ContexteRouteur>()({
  component: Outlet,
  notFoundComponent: () => (
    <div className="mx-auto w-full max-w-xl px-4 py-16">
      <NotFoundPage />
    </div>
  ),
});

/* ---------- Connexion (publique) ---------- */

const connexionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/connexion",
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
  }),
  beforeLoad: async ({ context }) => {
    // Déjà connecté : inutile de revoir le formulaire.
    const moi = await chargerSession(context.queryClient);
    if (moi?.role === "CLIENT") throw redirect({ to: "/espace-client" });
    if (moi) throw redirect({ to: ecranDAccueil(moi.role) ?? "/" });
  },
  component: ConnexionPage,
});

/* ---------- Espace client (phase 5) ---------- */

const espaceClientRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/espace-client",
  beforeLoad: async ({ context, location }) => {
    const moi = await chargerSession(context.queryClient);
    if (!moi) throw redirect({ to: "/connexion", search: { redirect: location.href } });
    if (moi.role !== "CLIENT") throw redirect({ to: ecranDAccueil(moi.role) ?? "/" });
  },
  component: lazyRouteComponent(() => import("@/features/client/EspaceClientLayout"), "EspaceClientLayout"),
  errorComponent: ErreurPage,
});

const accueilClientRoute = createRoute({
  getParentRoute: () => espaceClientRoute,
  path: "/",
  component: lazyRouteComponent(() => import("@/features/client/AccueilClientPage"), "AccueilClientPage"),
});

const catalogueRoute = createRoute({
  getParentRoute: () => espaceClientRoute,
  path: "catalogue",
  component: lazyRouteComponent(() => import("@/features/client/CataloguePage"), "CataloguePage"),
});

const mesCommandesRoute = createRoute({
  getParentRoute: () => espaceClientRoute,
  path: "commandes",
  component: lazyRouteComponent(() => import("@/features/client/CommandesClientPages"), "MesCommandesPage"),
});

const commandeClientRoute = createRoute({
  getParentRoute: () => espaceClientRoute,
  path: "commandes/$id",
  component: lazyRouteComponent(() => import("@/features/client/CommandesClientPages"), "CommandeClientPage"),
});

/* ---------- Application de gestion (personnel) ---------- */

/** Mise en page gardée : session obligatoire, comptes clients renvoyés vers leur espace. */
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "app",
  beforeLoad: async ({ context, location }) => {
    const moi = await chargerSession(context.queryClient);
    if (!moi) throw redirect({ to: "/connexion", search: { redirect: location.href } });
    if (moi.role === "CLIENT") throw redirect({ to: "/espace-client" });
    return { moi };
  },
  component: AppShell,
  errorComponent: ErreurPage,
});

const indexRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/",
  beforeLoad: ({ context }) => {
    throw redirect({ to: ecranDAccueil(context.moi.role) ?? "/connexion" });
  },
});

const socleRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/socle",
  component: lazyRouteComponent(() => import("@/features/socle/SoclePage"), "SoclePage"),
});

/** Écrans construits ; les autres restent réservés jusqu'à leur phase. */
const ecransConstruits: Partial<Record<string, RouteComponent>> = {
  "/utilisateurs": lazyRouteComponent(() => import("@/features/utilisateurs/UtilisateursPage"), "UtilisateursPage"),
  "/produits": lazyRouteComponent(() => import("@/features/referentiels/ProduitsPage"), "ProduitsPage"),
  "/fournisseurs": lazyRouteComponent(() => import("@/features/referentiels/TiersPage"), "FournisseursPage"),
  "/clients": lazyRouteComponent(() => import("@/features/clients/ClientsPage"), "ClientsPage"),
  "/stock": lazyRouteComponent(() => import("@/features/stock/StockPage"), "StockPage"),
  "/reception": lazyRouteComponent(() => import("@/features/stock/ReceptionPage"), "ReceptionPage"),
  "/inventaires": lazyRouteComponent(() => import("@/features/stock/InventairesPage"), "InventairesPage"),
  "/commandes": lazyRouteComponent(() => import("@/features/commandes/CommandesPage"), "CommandesPage"),
  "/preparation": lazyRouteComponent(() => import("@/features/commandes/PreparationPage"), "PreparationPage"),
  "/livraisons": lazyRouteComponent(() => import("@/features/commandes/LivraisonsPage"), "LivraisonsPage"),
  "/alertes": lazyRouteComponent(() => import("@/features/qualite/AlertesPage"), "AlertesPage"),
  "/tracabilite": lazyRouteComponent(() => import("@/features/qualite/TracabilitePage"), "TracabilitePage"),
  "/rappels": lazyRouteComponent(() => import("@/features/qualite/RappelsPage"), "RappelsPage"),
  "/tableau-de-bord": lazyRouteComponent(() => import("@/features/tableau/TableauDeBordPage"), "TableauDeBordPage"),
};

// RG-10 : chaque écran vérifie le rôle avant de se charger.
const entryRoutes = allEntries.map((entry) =>
  createRoute({
    getParentRoute: () => appRoute,
    path: entry.path,
    beforeLoad: ({ context }) => {
      if (!peutOuvrir(context.moi.role, entry.path)) throw new AccesRefuse();
    },
    errorComponent: ErreurPage,
    component: ecransConstruits[entry.path] ?? (() => <PlaceholderPage entry={entry} />),
  }),
);

const routeTree = rootRoute.addChildren([
  connexionRoute,
  espaceClientRoute.addChildren([accueilClientRoute, catalogueRoute, mesCommandesRoute, commandeClientRoute]),
  appRoute.addChildren([indexRoute, socleRoute, ...entryRoutes]),
]);

export function creerRouteur(queryClient: QueryClient) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    // La garde consulte le cache de TanStack Query : le routeur n'a pas besoin du sien.
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
    // Sur grand écran, c'est le panneau de travail qui défile, pas la fenêtre.
    scrollToTopSelectors: [`#${PANNEAU_DEFILANT}`],
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof creerRouteur>;
  }
}
