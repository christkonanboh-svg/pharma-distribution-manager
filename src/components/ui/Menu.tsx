import type { LucideIcon } from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";

interface TriggerProps {
  id: string;
  "aria-haspopup": "menu";
  "aria-expanded": boolean;
  "aria-controls": string;
  onClick: () => void;
  ref: (el: HTMLButtonElement | null) => void;
}

const CloseContext = createContext<() => void>(() => {});

interface MenuProps {
  trigger: (props: TriggerProps) => ReactNode;
  children: ReactNode;
  align?: "start" | "end";
  className?: string;
}

/** Menu déroulant : Échap et clic extérieur ferment, flèches haut/bas parcourent les entrées. */
export function Menu({ trigger, children, align = "end", className }: MenuProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus();
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === "Tab") {
      setOpen(false);
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = Array.from(
      listRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [],
    );
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "ArrowDown" ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
    items[next]?.focus();
  }

  return (
    <div ref={rootRef} className="relative">
      {trigger({
        id: `${id}-trigger`,
        "aria-haspopup": "menu",
        "aria-expanded": open,
        "aria-controls": `${id}-menu`,
        onClick: () => setOpen((o) => !o),
        ref: (el) => {
          triggerRef.current = el;
        },
      })}
      {open ? (
        <div
          ref={listRef}
          id={`${id}-menu`}
          role="menu"
          aria-labelledby={`${id}-trigger`}
          onKeyDown={onKeyDown}
          className={cn(
            "absolute top-full z-50 mt-1.5 min-w-56 animate-[pop-in_140ms_ease-out] rounded-xl border border-line bg-surface shadow-card p-1 shadow-pop",
            align === "end" ? "right-0" : "left-0",
            className,
          )}
        >
          <CloseContext.Provider value={() => close()}>{children}</CloseContext.Provider>
        </div>
      ) : null}
    </div>
  );
}

interface MenuItemProps {
  icon?: LucideIcon;
  onSelect?: () => void;
  children: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  /** Élément de droite : raccourci, coche… */
  trailing?: ReactNode;
}

export function MenuItem({ icon: Icon, onSelect, children, danger, disabled, trailing }: MenuItemProps) {
  const close = useContext(CloseContext);
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      disabled={disabled}
      onClick={() => {
        onSelect?.();
        close();
      }}
      className={cn(
        "flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left text-sm outline-none",
        "focus-visible:bg-surface-2 hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-50",
        danger ? "text-[#be123c] dark:text-[#fda4af]" : "text-fg",
      )}
    >
      {Icon ? <Icon className="size-4 shrink-0 text-fg-subtle" strokeWidth={1.75} aria-hidden /> : null}
      <span className="flex-1 truncate">{children}</span>
      {trailing}
    </button>
  );
}

export function MenuSeparator() {
  return <div role="separator" className="-mx-1 my-1 h-px bg-line" />;
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <div className="px-2 pt-1.5 pb-1 text-xs text-fg-subtle">{children}</div>;
}
