import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface TooltipProps {
  label: string;
  children: ReactNode;
  /** Quand false, l'info-bulle ne s'affiche pas (ex. barre latérale dépliée). */
  enabled?: boolean;
  /** À droite (barre latérale) ou dessous (barre du haut). */
  side?: "right" | "bottom";
}

/**
 * Affichée dans <body> en position fixe : elle n'est jamais coupée par un
 * conteneur défilant (la barre latérale réduite a un overflow).
 * Purement visuelle : le nom accessible reste porté par l'élément lui-même.
 */
export function Tooltip({ label, children, enabled = true, side = "right" }: TooltipProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  function show() {
    if (!enabled) return;
    const target = ref.current?.firstElementChild ?? ref.current;
    if (!target) return;
    const r = target.getBoundingClientRect();
    setPos(side === "right" ? { x: r.right + 8, y: r.top + r.height / 2 } : { x: r.left + r.width / 2, y: r.bottom + 6 });
  }
  const hide = () => setPos(null);

  return (
    <span
      ref={ref}
      className="contents"
      onPointerEnter={show}
      onPointerLeave={hide}
      onFocusCapture={show}
      onBlurCapture={hide}
    >
      {children}
      {pos && enabled
        ? createPortal(
            <span
              aria-hidden
              style={{ left: pos.x, top: pos.y }}
              className={`pointer-events-none fixed z-[100] ${side === "right" ? "-translate-y-1/2" : "-translate-x-1/2"} animate-[fade-in_120ms_ease-out] rounded-md bg-fg px-2 py-1 text-xs font-medium whitespace-nowrap text-canvas shadow-pop`}
            >
              {label}
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}
