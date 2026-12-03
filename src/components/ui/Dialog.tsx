import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { IconButton } from "./IconButton";

interface ModalBaseProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Titre masqué visuellement mais lu par les lecteurs d'écran. */
  hideHeader?: boolean;
}

/**
 * S'appuie sur <dialog> natif : piège du focus, touche Échap, couche supérieure
 * (jamais masqué par un z-index) et retour du focus sont fournis par le navigateur.
 */
function ModalBase({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
  bodyClassName,
  hideHeader,
}: ModalBaseProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClose={onClose}
      onClick={(e) => {
        // Un clic sur le voile (hors du contenu) ferme.
        if (e.target === e.currentTarget) onClose();
      }}
      className={cn(
        "border-line bg-surface p-0 text-fg shadow-pop backdrop:bg-overlay",
        "backdrop:animate-[fade-in_160ms_ease-out]",
        className,
      )}
    >
      <div className="flex h-full max-h-[inherit] flex-col">
        {hideHeader ? (
          // Le contenu fournit son propre en-tête (et son bouton de fermeture).
          <h2 id={titleId} className="sr-only">
            {title}
          </h2>
        ) : (
          <header className="flex items-start gap-4 px-5 pt-4 pb-3">
            <div className="min-w-0 flex-1 pt-1">
              <h2 id={titleId} className="text-base font-semibold text-fg">
                {title}
              </h2>
              {description ? (
                <p id={descId} className="mt-1 text-[15px] text-fg-muted">
                  {description}
                </p>
              ) : null}
            </div>
            <IconButton icon={X} label="Fermer" onClick={onClose} className="-mr-2" />
          </header>
        )}
        {/* Sans contenu (simple confirmation), pas de bloc vide entre le texte et les boutons. */}
        {children ? (
          <div className={cn("min-h-0 flex-1 overflow-y-auto px-5 pb-5", bodyClassName)}>{children}</div>
        ) : (
          <div className="pb-2" />
        )}
        {footer ? (
          <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>
        ) : null}
      </div>
    </dialog>
  );
}

type DialogProps = Omit<ModalBaseProps, "className"> & { size?: "sm" | "md" | "lg" };

export function Dialog({ size = "md", ...props }: DialogProps) {
  return (
    <ModalBase
      {...props}
      className={cn(
        "m-auto w-[calc(100%-2rem)] rounded-lg border",
        "open:animate-[pop-in_160ms_ease-out]",
        size === "sm" && "max-w-sm",
        size === "md" && "max-w-lg",
        size === "lg" && "max-w-2xl",
      )}
    />
  );
}

type SheetProps = Omit<ModalBaseProps, "className"> & { side?: "right" | "left"; width?: string };

/** Fiche latérale : pleine hauteur, glisse depuis le bord. */
export function Sheet({ side = "right", width, ...props }: SheetProps) {
  return (
    <ModalBase
      {...props}
      className={cn(
        "my-0 h-dvh max-h-none w-full rounded-none",
        side === "right"
          ? "mr-0 ml-auto max-w-md border-l open:animate-[slide-in-right_220ms_cubic-bezier(0.2,0.8,0.2,1)]"
          : "mr-auto ml-0 max-w-72 border-r open:animate-[slide-in-left_220ms_cubic-bezier(0.2,0.8,0.2,1)]",
        width,
      )}
    />
  );
}
