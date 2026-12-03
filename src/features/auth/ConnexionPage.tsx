import { useMutation, useQueryClient } from "@tanstack/react-query";
import { getRouteApi, useRouter } from "@tanstack/react-router";
import { ChevronDown, CircleAlert, PackageCheck, ShieldCheck, Truck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { seConnecter } from "@/api/auth";
import { ApiErreur } from "@/api/client";
import { BasculeTheme } from "@/components/layout/BasculeTheme";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Logo } from "@/components/ui/Logo";
import { ecranDAccueil } from "@/domain/permissions";
import { role } from "@/domain/roles";
import { cn } from "@/lib/cn";
import { comptesInitiaux, MOT_DE_PASSE_DEMO } from "@/mocks/donnees";

const route = getRouteApi("/connexion");

/** Comptes proposés pour la démonstration : un par rôle, actifs. */
const comptesDemo = comptesInitiaux.filter(
  (c, i, tous) => c.statut === "ACTIF" && tous.findIndex((d) => d.role === c.role) === i,
);

const avantages = [
  {
    icon: ShieldCheck,
    titre: "Traçabilité pharmaceutique",
    texte: "Suivi des lots, de la réception jusqu’à la remise au client.",
  },
  {
    icon: PackageCheck,
    titre: "Gestion des stocks selon FEFO",
    texte: "Priorité aux lots dont la péremption est la plus proche.",
  },
  {
    icon: Truck,
    titre: "Maîtrise des commandes et livraisons",
    texte: "Pilotage des préparations, expéditions et confirmations.",
  },
] as const;

/** N'accepte qu'un retour vers une page de l'application (pas d'URL externe). */
function retourSur(redirect: string | undefined): string | null {
  return redirect && redirect.startsWith("/") && !redirect.startsWith("//") ? redirect : null;
}

export function ConnexionPage() {
  const { redirect } = route.useSearch();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreurs, setErreurs] = useState<{ identifiant?: string; mot_de_passe?: string }>({});
  const [demoOuverte, setDemoOuverte] = useState(false);

  const connexion = useMutation({
    mutationFn: () => seConnecter(queryClient, { identifiant: identifiant.trim(), mot_de_passe: motDePasse }),
    onSuccess: async (moi) => {
      if (moi.role === "CLIENT") {
        await router.navigate({ to: "/espace-client" });
        return;
      }
      const retour = retourSur(redirect);
      if (retour) router.history.push(retour);
      else await router.navigate({ to: ecranDAccueil(moi.role) ?? "/" });
    },
  });

  function envoyer(e: FormEvent) {
    e.preventDefault();
    const manquants = {
      identifiant: identifiant.trim() ? undefined : "Indiquez votre identifiant.",
      mot_de_passe: motDePasse ? undefined : "Indiquez votre mot de passe.",
    };
    setErreurs(manquants);
    if (manquants.identifiant || manquants.mot_de_passe) return;
    connexion.mutate();
  }

  function remplir(id: string) {
    setIdentifiant(id);
    setMotDePasse(MOT_DE_PASSE_DEMO);
    setErreurs({});
    connexion.reset();
  }

  const messageErreur =
    connexion.error instanceof ApiErreur ? connexion.error.message : connexion.error ? "Connexion impossible." : null;

  return (
    <div className="grid min-h-dvh bg-canvas lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,34rem)_minmax(0,1fr)]">
      {/* Volet identité : sobre, professionnel, dans les couleurs du cadre. */}
      <aside className="relative hidden overflow-hidden border-r border-frame-line bg-[linear-gradient(160deg,#08232d_0%,#0b3440_52%,#0e5560_100%)] p-10 text-frame-fg lg:flex lg:flex-col xl:p-12">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(95,212,202,0.12),transparent_55%)]" />
        <Logo inverse complet className="relative z-10" />

        <div className="relative z-10 mt-auto max-w-lg">
          <p className="text-xs font-semibold tracking-[0.08em] text-frame-accent uppercase">Distribution pharmaceutique</p>
          <h2 className="mt-4 text-3xl leading-tight font-bold tracking-tight text-white xl:text-[2.5rem]">
            Gestion de la distribution pharmaceutique
          </h2>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-frame-muted">
            DPCI centralise les opérations de réception, stock, commandes et livraisons pour assurer une distribution fiable et traçable.
          </p>

          <ul className="mt-8 grid gap-4">
            {avantages.map(({ icon: Icone, titre, texte }) => (
              <li key={titre} className="flex items-start gap-3">
                <span
                  aria-hidden
                  className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg border border-white/12 bg-white/[0.06] text-frame-accent"
                >
                  <Icone className="size-[18px]" strokeWidth={1.8} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold text-white">{titre}</span>
                  <span className="block text-sm leading-relaxed text-frame-muted">{texte}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Croix de pharmacie au trait, en filigrane. */}
        <svg
          aria-hidden
          viewBox="0 0 120 120"
          className="pointer-events-none absolute -top-10 -right-24 size-[26rem] text-white/[0.05]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
        >
          <path d="M44 10h32v34h34v32H76v34H44V76H10V44h34z" />
          <path d="M50 16h20v34h34v20H70v34H50V70H16V50h34z" />
        </svg>
      </aside>

      <main className="motif-croix relative flex flex-col items-center px-4 py-12 sm:py-16 lg:justify-center lg:py-12">
        <div className="absolute top-3 right-3">
          <BasculeTheme />
        </div>

        <div className="w-full max-w-[26rem] animate-[entree_320ms_cubic-bezier(0.2,0.8,0.2,1)]">
          <Logo className="mb-8 lg:hidden" />

          <div className="mb-8">
            <h1 className="text-2xl font-bold tracking-tight text-fg sm:text-[1.75rem]">Bienvenue dans votre espace</h1>
            <p className="mt-2 text-sm leading-relaxed text-fg-muted">
              Connectez-vous pour accéder à l’espace de gestion de la DPCI.
            </p>
          </div>

          <form onSubmit={envoyer} noValidate className="grid gap-4">
            {messageErreur ? (
              <div
                role="alert"
                className="t-rose tone-soft flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-[15px] text-tone-ink"
              >
                <CircleAlert className="mt-px size-4 shrink-0 text-tone" strokeWidth={1.75} aria-hidden />
                {messageErreur}
              </div>
            ) : null}

            <TextField
              label="Identifiant"
              name="identifiant"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              value={identifiant}
              onChange={(e) => setIdentifiant(e.target.value)}
              error={erreurs.identifiant}
            />
            <TextField
              label="Mot de passe"
              name="mot_de_passe"
              type="password"
              autoComplete="current-password"
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              error={erreurs.mot_de_passe}
            />

            <Button type="submit" variant="primary" size="lg" loading={connexion.isPending} className="mt-1 w-full">
              Se connecter
            </Button>
          </form>

          <section aria-labelledby="comptes-demo" className="mt-8 border-t border-line pt-5">
            <button
              type="button"
              id="comptes-demo"
              aria-expanded={demoOuverte}
              aria-controls="comptes-demo-panel"
              onClick={() => setDemoOuverte((v) => !v)}
              className="flex w-full items-center justify-between gap-3 rounded-md py-1 text-left"
            >
              <span>
                <span className="block text-[15px] font-semibold text-fg">Comptes de démonstration</span>
                <span className="block text-xs text-fg-subtle">Accès rapide pour tester les rôles</span>
              </span>
              <ChevronDown
                className={cn("size-4 shrink-0 text-fg-muted transition-transform duration-200", demoOuverte && "rotate-180")}
                strokeWidth={1.75}
                aria-hidden
              />
            </button>

            {demoOuverte ? (
              <div id="comptes-demo-panel" className="mt-3">
                <p className="mb-3 text-xs text-fg-subtle">
                  Mot de passe commun : <span className="font-mono font-medium text-fg-muted">{MOT_DE_PASSE_DEMO}</span>. Un clic remplit le formulaire.
                </p>
                <ul className="grid gap-px overflow-hidden rounded-lg border border-line bg-line">
                  {comptesDemo.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => remplir(c.identifiant)}
                        className="flex w-full items-center justify-between gap-3 bg-surface px-3 py-2.5 text-left transition-colors hover:bg-surface-2 focus-visible:bg-surface-2"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-[15px] font-semibold text-fg">{c.identifiant}</span>
                          <span className="block truncate text-xs text-fg-subtle">{c.nom}</span>
                        </span>
                        <span className="shrink-0 text-xs text-fg-muted">{role[c.role].label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        </div>
      </main>
    </div>
  );
}
