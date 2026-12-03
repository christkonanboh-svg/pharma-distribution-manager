import { Link } from "@tanstack/react-router";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Logo, LogoMark } from "@/components/ui/Logo";
import { Tooltip } from "@/components/ui/Tooltip";
import { cn } from "@/lib/cn";
import { SidebarNav } from "./SidebarNav";

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

/**
 * Navigation des écrans larges (1024 px et plus), posée sur le cadre sombre :
 * 256 px dépliée, 72 px réduite. Le panneau de travail clair est à côté.
 */
export function Sidebar({ collapsed, onToggle }: SidebarProps) {
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = collapsed ? "Déplier le menu" : "Réduire le menu";
  return (
    <aside
      className={cn(
        "hidden h-dvh shrink-0 flex-col bg-frame text-frame-fg transition-[width] duration-200 ease-out lg:flex",
        collapsed ? "w-[72px]" : "w-64",
      )}
    >
      <div className={cn("flex h-16 shrink-0 items-center", collapsed ? "justify-center" : "px-5")}>
        <Link to="/tableau-de-bord" aria-label="DPCI, tableau de bord" className="rounded-md">
          {collapsed ? <LogoMark /> : <Logo inverse complet />}
        </Link>
      </div>

      <SidebarNav collapsed={collapsed} />

      <div className="shrink-0 border-t border-frame-line p-3">
        <Tooltip label={toggleLabel} enabled={collapsed}>
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={!collapsed}
            aria-label={toggleLabel}
            className={cn(
              "flex h-9 w-full items-center gap-3 rounded-md text-[15px] whitespace-nowrap text-frame-muted transition-colors hover:bg-frame-2 hover:text-frame-fg",
              collapsed ? "justify-center" : "px-3",
            )}
          >
            <ToggleIcon className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden />
            {collapsed ? null : <span>Réduire le menu</span>}
          </button>
        </Tooltip>
      </div>
    </aside>
  );
}
