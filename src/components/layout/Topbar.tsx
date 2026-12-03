import { Link, useRouterState } from "@tanstack/react-router";
import { Bell, Check, ChevronDown, ChevronRight, LogOut, Menu as MenuIcon, Monitor, Moon, Sun } from "lucide-react";
import { allEntries } from "@/app/navigation";
import { intitule, useDeconnexion, useMoi } from "@/app/session";
import { Avatar } from "@/components/ui/Avatar";
import { IconButton } from "@/components/ui/IconButton";
import { Menu, MenuItem, MenuLabel, MenuSeparator } from "@/components/ui/Menu";
import { Tooltip } from "@/components/ui/Tooltip";
import { peutOuvrir } from "@/domain/permissions";
import { cn } from "@/lib/cn";
import { setThemePreference, useThemePreference, type ThemePreference } from "@/lib/theme";
import { BasculeTheme } from "./BasculeTheme";

const themes: { id: ThemePreference; label: string; icon: typeof Sun }[] = [
  { id: "light", label: "Thème clair", icon: Sun },
  { id: "dark", label: "Thème sombre", icon: Moon },
  { id: "system", label: "Thème du système", icon: Monitor },
];

function useCrumbs() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (pathname === "/socle") return { section: "Développement", page: "Socle" };
  const entry = allEntries.find((e) => pathname === e.path || pathname.startsWith(`${e.path}/`));
  return entry ? { section: entry.section, page: entry.label } : null;
}

const classeIcone = cn(
  "inline-flex size-9 shrink-0 items-center justify-center rounded-md text-fg-muted transition-colors",
  "hover:bg-surface-2 hover:text-fg",
);

export function Topbar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const crumbs = useCrumbs();
  const theme = useThemePreference();
  const moi = useMoi();
  const { deconnecter, enCours } = useDeconnexion();

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-line bg-canvas px-3 sm:px-4 lg:px-8">
      <IconButton icon={MenuIcon} label="Ouvrir le menu" onClick={onOpenMenu} className="lg:hidden" />

      {crumbs ? (
        <nav aria-label="Fil d’Ariane" className="min-w-0">
          <ol className="flex items-center gap-1.5 text-sm">
            <li className="hidden items-center gap-1.5 text-fg-subtle sm:flex">
              {crumbs.section}
              <ChevronRight className="size-3.5" strokeWidth={2} aria-hidden />
            </li>
            <li aria-current="page" className="truncate font-semibold text-fg">
              {crumbs.page}
            </li>
          </ol>
        </nav>
      ) : null}

      <div className="ml-auto flex items-center gap-1">
        {peutOuvrir(moi.role, "/alertes") ? (
          <Tooltip label="Alertes" side="bottom">
            <Link to="/alertes" aria-label="Alertes" className={cn(classeIcone, "data-[status=active]:bg-accent-soft data-[status=active]:text-accent-ink")}>
              <Bell className="size-[18px]" strokeWidth={1.75} aria-hidden />
            </Link>
          </Tooltip>
        ) : null}
        <BasculeTheme />
        <span aria-hidden className="mx-2 hidden h-6 w-px bg-line sm:block" />
        <Menu
          trigger={(props) => (
            <button
              type="button"
              {...props}
              className="flex h-10 items-center gap-2.5 rounded-md pr-2 pl-1 transition-colors hover:bg-surface-2 aria-expanded:bg-surface-2"
            >
              <Avatar name={moi.nom} />
              <span className="hidden text-left leading-tight md:block">
                <span className="block text-[15px] font-semibold text-fg">{moi.nom}</span>
                <span className="block text-xs text-fg-subtle">{intitule(moi)}</span>
              </span>
              <ChevronDown className="size-4 text-fg-subtle" strokeWidth={1.75} aria-hidden />
              <span className="sr-only">Menu du compte</span>
            </button>
          )}
        >
          <div className="px-2 pt-1.5 pb-2">
            <p className="text-sm font-medium text-fg">{moi.nom}</p>
            <p className="text-xs text-fg-subtle">
              {moi.identifiant} · {intitule(moi)}
            </p>
          </div>
          <MenuSeparator />
          <MenuLabel>Apparence</MenuLabel>
          {themes.map((t) => (
            <MenuItem
              key={t.id}
              icon={t.icon}
              onSelect={() => setThemePreference(t.id)}
              trailing={theme === t.id ? <Check className="size-4 text-accent-ink" strokeWidth={2} aria-label="actif" /> : null}
            >
              {t.label}
            </MenuItem>
          ))}
          <MenuSeparator />
          <MenuItem icon={LogOut} disabled={enCours} onSelect={() => void deconnecter()}>
            Se déconnecter
          </MenuItem>
        </Menu>
      </div>
    </header>
  );
}
