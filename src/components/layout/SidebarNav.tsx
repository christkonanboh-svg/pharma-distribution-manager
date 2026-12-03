import { Link } from "@tanstack/react-router";
import { Blocks } from "lucide-react";
import { useId } from "react";
import { navigation, type NavEntry } from "@/app/navigation";
import { useMoi } from "@/app/session";
import { Tooltip } from "@/components/ui/Tooltip";
import { peutOuvrir } from "@/domain/permissions";
import { cn } from "@/lib/cn";

const devSection = {
  label: "Développement",
  entries: [{ path: "/socle", label: "Socle", icon: Blocks, phase: 0, besoins: "" } satisfies NavEntry],
};

interface SidebarNavProps {
  collapsed?: boolean;
  onNavigate?: () => void;
}

export function SidebarNav({ collapsed = false, onNavigate }: SidebarNavProps) {
  const base = useId();
  const { role } = useMoi();
  // RG-10 : seuls les écrans ouverts au rôle connecté apparaissent ; une section vide disparaît.
  const visibles = navigation
    .map((s) => ({ ...s, entries: s.entries.filter((e) => peutOuvrir(role, e.path)) }))
    .filter((s) => s.entries.length > 0);
  const sections = import.meta.env.DEV ? [...visibles, devSection] : visibles;
  return (
    <nav
      aria-label="Navigation principale"
      className={cn(
        "min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-3 pt-2 pb-4 [scrollbar-color:var(--frame-line)_transparent]",
        // Réduite, la barre n'a que 72 px : une barre de défilement visible décentrerait les icônes.
        collapsed && "[scrollbar-width:none]",
      )}
    >
      {sections.map((section, i) => {
        const headingId = `${base}-s${i}`;
        return (
          <div key={section.label} className={cn(i > 0 && (collapsed ? "mt-3" : "mt-6"))}>
            {collapsed && i > 0 ? <div aria-hidden className="mx-3 mb-3 h-px bg-frame-line" /> : null}
            <p
              id={headingId}
              className={cn(collapsed ? "sr-only" : "px-3 pb-2 text-xs font-semibold text-frame-muted")}
            >
              {section.label}
            </p>
            <ul aria-labelledby={headingId} className="grid gap-0.5">
              {section.entries.map((entry) => (
                <li key={entry.path}>
                  <Tooltip label={entry.label} enabled={collapsed}>
                    <Link
                      to={entry.path}
                      onClick={onNavigate}
                      className={cn(
                        // Écran actif : fond éclairci et filet sarcelle à gauche, comme l'onglet d'un dossier.
                        "relative flex h-9 items-center gap-3 rounded-md text-sm whitespace-nowrap text-frame-muted transition-colors",
                        "hover:bg-frame-2 hover:text-frame-fg",
                        "data-[status=active]:bg-frame-2 data-[status=active]:font-semibold data-[status=active]:text-frame-fg",
                        "before:absolute before:inset-y-2 before:-left-3 before:w-[3px] before:rounded-r before:bg-frame-accent before:opacity-0 data-[status=active]:before:opacity-100",
                        collapsed ? "justify-center px-0" : "px-3",
                      )}
                    >
                      <entry.icon className="size-[18px] shrink-0 opacity-90" strokeWidth={1.75} aria-hidden />
                      <span className={cn(collapsed ? "sr-only" : "truncate")}>{entry.label}</span>
                    </Link>
                  </Tooltip>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
