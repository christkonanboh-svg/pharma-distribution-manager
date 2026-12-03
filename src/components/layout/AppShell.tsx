import { Outlet, useRouterState } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { Sheet } from "@/components/ui/Dialog";
import { IconButton } from "@/components/ui/IconButton";
import { Logo } from "@/components/ui/Logo";
import { useSidebarCollapsed } from "@/lib/useSidebar";
import { Sidebar } from "./Sidebar";
import { SidebarNav } from "./SidebarNav";
import { Topbar } from "./Topbar";

/** Conteneur qui défile sur grand écran : le routeur le remet en haut à chaque navigation. */
export const PANNEAU_DEFILANT = "panneau";

export function AppShell() {
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  // Le menu mobile se ferme si on navigue ou si l'écran s'élargit.
  useEffect(() => setMobileOpen(false), [pathname]);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 64rem)");
    const onChange = () => mq.matches && setMobileOpen(false);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return (
    // Écrans larges : cadre sombre (navigation) et panneau de travail clair en retrait,
    // qui défile seul. Petits écrans : page classique, la navigation passe dans un tiroir.
    <div className="relative flex min-h-dvh bg-canvas lg:h-dvh lg:overflow-hidden lg:bg-frame">
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[110] focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow-pop"
      >
        Aller au contenu
      </a>

      <Sidebar collapsed={collapsed} onToggle={toggleCollapsed} />

      <div
        id={PANNEAU_DEFILANT}
        className="relative flex min-w-0 flex-1 flex-col lg:my-2 lg:mr-2 lg:overflow-y-auto lg:rounded-xl lg:border lg:border-frame-line lg:bg-canvas motif-croix lg:[scrollbar-gutter:stable]"
      >
        <Topbar onOpenMenu={() => setMobileOpen(true)} />
        <main id="contenu" tabIndex={-1} className="w-full flex-1 px-4 py-6 outline-none sm:px-6 lg:px-10 lg:py-8">
          {/* La clé rejoue la petite entrée à chaque changement d'écran (pas aux changements de filtre). */}
          <div key={pathname} className="animate-[entree_240ms_cubic-bezier(0.2,0.8,0.2,1)]">
            <Outlet />
          </div>
        </main>
      </div>

      <Sheet
        side="left"
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        title="Menu"
        hideHeader
        bodyClassName="flex flex-col bg-frame p-0 text-frame-fg"
      >
        <div className="flex h-16 shrink-0 items-center justify-between pr-2 pl-5">
          <Logo inverse complet />
          <IconButton
            icon={X}
            label="Fermer le menu"
            onClick={() => setMobileOpen(false)}
            className="text-frame-muted hover:bg-frame-2 hover:text-frame-fg"
          />
        </div>
        <SidebarNav onNavigate={() => setMobileOpen(false)} />
      </Sheet>
    </div>
  );
}
