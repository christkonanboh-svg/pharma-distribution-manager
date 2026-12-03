import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** `ComponentProps<"button">` inclut `ref` (React 19) : utilisable comme déclencheur de menu. */
interface IconButtonProps extends ComponentProps<"button"> {
  icon: LucideIcon;
  /** Obligatoire : seul nom accessible du bouton. */
  label: string;
  variant?: "ghost" | "secondary";
}

/** Zone cliquable de 36 x 36 px, icône de 18 px. */
export function IconButton({ icon: Icon, label, variant = "ghost", className, type = "button", ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-md transition-colors",
        "disabled:pointer-events-none disabled:opacity-50",
        variant === "ghost"
          ? "text-fg-muted hover:bg-surface-2 hover:text-fg"
          : "border border-line-strong bg-surface text-fg-muted shadow-xs hover:bg-surface-2 hover:text-fg",
        className,
      )}
      {...props}
    >
      <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
    </button>
  );
}
