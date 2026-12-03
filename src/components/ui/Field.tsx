import type { LucideIcon } from "lucide-react";
import { Check, ChevronDown } from "lucide-react";
import {
  Children,
  Fragment,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";

const control = cn(
  "h-9 w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-fg shadow-xs transition-colors",
  "placeholder:text-fg-subtle focus-visible:border-accent focus-visible:outline-offset-0",
  "disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-fg-subtle",
  "aria-invalid:border-[#e11d48]",
);

interface FieldShellProps {
  label: string;
  /** Libellé lu par les lecteurs d’écran mais masqué (barres de filtres). */
  labelHidden?: boolean;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: (ids: { id: string; describedBy?: string }) => ReactNode;
}

/** Relie libellé, contrôle, aide et erreur pour les lecteurs d’écran. */
function FieldShell({ label, labelHidden, hint, error, required, className, children }: FieldShellProps) {
  const id = useId();
  const hintId = hint ? `${id}-aide` : undefined;
  const errorId = error ? `${id}-erreur` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={id} className={labelHidden ? "sr-only" : "text-[15px] font-medium text-fg"}>
        {label}
        {required ? (
          <span className="ml-0.5 text-fg-subtle" aria-hidden>
            *
          </span>
        ) : null}
      </label>
      {children({ id, describedBy })}
      {error ? (
        <p id={errorId} className="text-sm text-[#be123c] dark:text-[#fda4af]">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-fg-subtle">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "children"> {
  label: string;
  labelHidden?: boolean;
  hint?: string;
  error?: string;
  icon?: LucideIcon;
}

export function TextField({ label, labelHidden, hint, error, icon: Icon, required, className, ...props }: InputProps) {
  return (
    <FieldShell label={label} labelHidden={labelHidden} hint={hint} error={error} required={required} className={className}>
      {({ id, describedBy }) => (
        <div className="relative">
          {Icon ? (
            <Icon
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle"
              strokeWidth={1.75}
              aria-hidden
            />
          ) : null}
          <input
            id={id}
            required={required}
            aria-describedby={describedBy}
            aria-invalid={error ? true : undefined}
            className={cn(control, Icon && "pl-9")}
            {...props}
          />
        </div>
      )}
    </FieldShell>
  );
}

/* ---------- Liste déroulante ---------- */

interface Choix {
  value: string;
  label: string;
  disabled: boolean;
}

function texte(n: ReactNode): string {
  return Children.toArray(n)
    .map((x) => (typeof x === "string" || typeof x === "number" ? String(x) : isValidElement<{ children?: ReactNode }>(x) ? texte(x.props.children) : ""))
    .join("");
}

/** Lit les `<option>` passées en enfants, comme pour un `<select>`. */
function lireChoix(children: ReactNode): Choix[] {
  const out: Choix[] = [];
  Children.forEach(children, (c) => {
    if (!isValidElement<{ value?: string | number; disabled?: boolean; children?: ReactNode }>(c)) return;
    if (c.type === "option") out.push({ value: String(c.props.value ?? ""), label: texte(c.props.children), disabled: Boolean(c.props.disabled) });
    else if (c.type === Fragment) out.push(...lireChoix(c.props.children));
  });
  return out;
}

const sansAccents = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

interface SelectProps {
  label: string;
  labelHidden?: boolean;
  hint?: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (e: { target: { value: string; name?: string } }) => void;
  /** Des `<option>`, comme pour un `<select>` ; une option vide et désactivée sert d'invite. */
  children: ReactNode;
}

const HAUTEUR_MAX = 336;

/**
 * Liste déroulante aux couleurs de l'application (clair et sombre), à la place de la liste du système.
 * Modèle « combobox à sélection seule » : le focus reste sur le bouton, les flèches parcourent les choix,
 * Entrée ou Espace choisit, Échap ferme, taper des lettres saute au choix qui commence ainsi.
 * La liste s'ouvre dans la couche supérieure (popover) : un tableau défilant ne peut pas la couper.
 */
export function SelectField({
  label,
  labelHidden,
  hint,
  error,
  required,
  disabled,
  className,
  name,
  value,
  defaultValue,
  onChange,
  children,
}: SelectProps) {
  const tous = lireChoix(children);
  // L'invite (« Choisir un livreur ») s'affiche dans le bouton, pas dans la liste.
  const choix = tous.filter((c) => !(c.disabled && c.value === ""));
  const [interne, setInterne] = useState(defaultValue ?? "");
  const courant = value ?? interne;
  const affiche = tous.find((c) => c.value === courant);
  const invite = !affiche || (affiche.disabled && affiche.value === "");

  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(-1);
  const bouton = useRef<HTMLButtonElement>(null);
  const liste = useRef<HTMLUListElement>(null);
  const listeId = useId();
  const frappe = useRef({ texte: "", depuis: 0 });

  const utilisables = choix.map((c, i) => (c.disabled ? -1 : i)).filter((i) => i >= 0);
  const indexCourant = choix.findIndex((c) => c.value === courant);

  function choisir(i: number) {
    const c = choix[i];
    if (!c || c.disabled) return;
    if (value === undefined) setInterne(c.value);
    if (c.value !== courant) onChange?.({ target: { value: c.value, name } });
  }

  function ouvrir(depart?: number) {
    if (disabled) return;
    setActif(depart ?? (indexCourant >= 0 ? indexCourant : (utilisables[0] ?? -1)));
    setOuvert(true);
  }

  function placer() {
    const b = bouton.current;
    const ul = liste.current;
    if (!b || !ul) return;
    const r = b.getBoundingClientRect();
    const dessous = innerHeight - r.bottom - 8;
    const dessus = r.top - 8;
    const versLeHaut = dessous < Math.min(ul.scrollHeight, HAUTEUR_MAX) && dessus > dessous;
    ul.style.minWidth = `${r.width}px`;
    ul.style.maxHeight = `${Math.max(140, Math.min(HAUTEUR_MAX, versLeHaut ? dessus : dessous))}px`;
    ul.style.left = `${Math.max(8, Math.min(r.left, innerWidth - ul.offsetWidth - 8))}px`;
    ul.style.top = versLeHaut ? "" : `${r.bottom + 4}px`;
    ul.style.bottom = versLeHaut ? `${innerHeight - r.top + 4}px` : "";
  }

  useLayoutEffect(() => {
    const ul = liste.current;
    if (!ul) return;
    const visible = ul.matches(":popover-open");
    if (ouvert && !visible) {
      ul.showPopover();
      placer();
    } else if (!ouvert && visible) {
      ul.hidePopover();
    }
  });

  // Fermée dès qu'on clique ailleurs, qu'on fait défiler la page ou qu'on redimensionne la fenêtre.
  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!bouton.current?.contains(t) && !liste.current?.contains(t)) setOuvert(false);
    };
    const defile = (e: Event) => {
      if (!liste.current?.contains(e.target as Node)) setOuvert(false);
    };
    const fermer = () => setOuvert(false);
    document.addEventListener("pointerdown", dehors);
    window.addEventListener("scroll", defile, true);
    window.addEventListener("resize", fermer);
    return () => {
      document.removeEventListener("pointerdown", dehors);
      window.removeEventListener("scroll", defile, true);
      window.removeEventListener("resize", fermer);
    };
  }, [ouvert]);

  useEffect(() => {
    if (ouvert && actif >= 0) document.getElementById(`${listeId}-${actif}`)?.scrollIntoView({ block: "nearest" });
  }, [ouvert, actif, listeId]);

  function deplacer(pas: number) {
    if (utilisables.length === 0) return;
    const pos = utilisables.indexOf(actif);
    const cible = pos < 0 ? (pas > 0 ? 0 : utilisables.length - 1) : Math.max(0, Math.min(utilisables.length - 1, pos + pas));
    setActif(utilisables[cible] ?? -1);
  }

  function chercher(lettre: string) {
    const maintenant = Date.now();
    const f = frappe.current;
    f.texte = (maintenant - f.depuis > 700 ? "" : f.texte) + sansAccents(lettre);
    f.depuis = maintenant;
    const depart = Math.max(0, actif);
    const ordre = [...utilisables.filter((i) => i > depart), ...utilisables.filter((i) => i <= depart)];
    const pareil = f.texte.length > 1 ? [depart, ...ordre] : ordre;
    const trouve = pareil.find((i) => sansAccents(choix[i]?.label ?? "").startsWith(f.texte));
    if (trouve !== undefined) {
      if (ouvert) setActif(trouve);
      else ouvrir(trouve);
    }
  }

  function clavier(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.altKey && e.key === "ArrowDown") {
      e.preventDefault();
      ouvrir();
      return;
    }
    if (!ouvert) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        ouvrir();
      } else if (e.key === "Home" || e.key === "End") {
        e.preventDefault();
        ouvrir(e.key === "Home" ? utilisables[0] : utilisables[utilisables.length - 1]);
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        chercher(e.key);
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        deplacer(1);
        break;
      case "ArrowUp":
        e.preventDefault();
        if (e.altKey) {
          choisir(actif);
          setOuvert(false);
        } else deplacer(-1);
        break;
      case "PageDown":
        e.preventDefault();
        deplacer(10);
        break;
      case "PageUp":
        e.preventDefault();
        deplacer(-10);
        break;
      case "Home":
        e.preventDefault();
        setActif(utilisables[0] ?? -1);
        break;
      case "End":
        e.preventDefault();
        setActif(utilisables[utilisables.length - 1] ?? -1);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        choisir(actif);
        setOuvert(false);
        break;
      case "Escape":
        e.preventDefault();
        setOuvert(false);
        break;
      case "Tab":
        choisir(actif);
        setOuvert(false);
        break;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) chercher(e.key);
    }
  }

  return (
    <FieldShell label={label} labelHidden={labelHidden} hint={hint} error={error} required={required} className={className}>
      {({ id, describedBy }) => (
        <div className="relative min-w-0">
          <button
            ref={bouton}
            id={id}
            type="button"
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={ouvert}
            aria-controls={listeId}
            aria-activedescendant={ouvert && actif >= 0 ? `${listeId}-${actif}` : undefined}
            aria-describedby={describedBy}
            aria-invalid={error ? true : undefined}
            aria-required={required || undefined}
            disabled={disabled}
            title={affiche && !invite ? affiche.label : undefined}
            onClick={() => (ouvert ? setOuvert(false) : ouvrir())}
            onKeyDown={clavier}
            onBlur={() => setOuvert(false)}
            className={cn(control, "flex items-center pr-9 text-left", ouvert && "border-accent", invite && "text-fg-subtle")}
          >
            <span className="min-w-0 flex-1 truncate">{affiche?.label ?? ""}</span>
          </button>
          <ChevronDown
            className={cn(
              "pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-fg-subtle transition-transform duration-150",
              ouvert && "rotate-180",
            )}
            strokeWidth={1.75}
            aria-hidden
          />
          {name ? <input type="hidden" name={name} value={courant} /> : null}
          <ul
            ref={liste}
            id={listeId}
            role="listbox"
            aria-label={label}
            popover="manual"
            className="fixed inset-auto m-0 max-w-[min(28rem,calc(100vw-1rem))] animate-[pop-in_120ms_ease-out] overflow-y-auto overscroll-contain rounded-lg border border-line bg-surface p-1 text-sm text-fg shadow-pop"
          >
            {choix.length === 0 ? <li className="px-3 py-2 text-fg-subtle">Aucun choix disponible</li> : null}
            {choix.map((c, i) => {
              const choisi = c.value === courant;
              return (
                <li
                  key={`${c.value}-${i}`}
                  id={`${listeId}-${i}`}
                  role="option"
                  aria-selected={choisi}
                  aria-disabled={c.disabled || undefined}
                  onMouseDown={(e) => e.preventDefault()}
                  onPointerMove={() => !c.disabled && actif !== i && setActif(i)}
                  onClick={() => {
                    if (c.disabled) return;
                    choisir(i);
                    setOuvert(false);
                  }}
                  className={cn(
                    "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md py-2 pr-3 pl-2.5",
                    i === actif && !c.disabled && "bg-surface-2",
                    choisi && "font-semibold",
                    c.disabled && "cursor-default text-fg-subtle",
                  )}
                >
                  <Check className={cn("size-4 shrink-0 text-accent-ink", choisi ? "opacity-100" : "opacity-0")} strokeWidth={2.25} aria-hidden />
                  <span className="min-w-0">{c.label}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </FieldShell>
  );
}
