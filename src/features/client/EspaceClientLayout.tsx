import { useQuery } from "@tanstack/react-query";
import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { ChevronDown, LogOut, Minus, Plus, ShoppingCart } from "lucide-react";
import { useState } from "react";
import { espaceClientQuery, useEnvoyerCommande } from "@/api/espaceClient";
import { useDeconnexion, useMoi } from "@/app/session";
import { BasculeTheme } from "@/components/layout/BasculeTheme";
import { ErreurFormulaire } from "@/components/liste/Annonce";
import { Avatar } from "@/components/ui/Avatar";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { TextField } from "@/components/ui/Field";
import { Logo } from "@/components/ui/Logo";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/Menu";
import { cn } from "@/lib/cn";
import { formatFcfa, pluriel } from "@/lib/format";
import { PanierProvider, QUANTITE_MAX, usePanier } from "./panier";

const liens = [
  { to: "/espace-client", label: "Accueil", exact: true },
  { to: "/espace-client/catalogue", label: "Catalogue", exact: false },
  { to: "/espace-client/commandes", label: "Mes commandes", exact: false },
] as const;

// L'en-tête est posé sur le cadre sombre, comme la navigation du personnel.
const classeLien = cn(
  "inline-flex h-9 shrink-0 items-center rounded-md px-3 text-sm whitespace-nowrap text-frame-muted transition-colors",
  "hover:bg-frame-2 hover:text-frame-fg",
  "data-[status=active]:bg-frame-2 data-[status=active]:font-semibold data-[status=active]:text-frame-fg",
);

function Navigation({ className }: { className?: string }) {
  return (
    <nav aria-label="Espace client" className={className}>
      {liens.map((l) => (
        <Link key={l.to} to={l.to} activeOptions={{ exact: l.exact }} className={classeLien}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

function BoutonPanier() {
  const { nombre, ouvrir } = usePanier();
  return (
    <button
      type="button"
      onClick={ouvrir}
      className={buttonClasses("ghost", "md", "gap-2 px-3 text-frame-fg hover:bg-frame-2 hover:text-frame-fg")}
      aria-label={nombre ? `Panier, ${nombre} produit${nombre > 1 ? "s" : ""}` : "Panier vide"}
    >
      <ShoppingCart className="size-4" strokeWidth={1.75} aria-hidden />
      <span className="hidden sm:inline">Panier</span>
      {nombre ? (
        <span className="min-w-6 rounded-full bg-frame-accent px-1.5 text-center text-sm leading-6 font-bold text-frame tabular-nums">
          {nombre}
        </span>
      ) : null}
    </button>
  );
}

function MenuCompte() {
  const moi = useMoi();
  const fiche = useQuery(espaceClientQuery);
  const { deconnecter } = useDeconnexion();
  return (
    <Menu
      trigger={(props) => (
        <button
          type="button"
          {...props}
          className="flex h-10 items-center gap-2 rounded-md pr-2 pl-1 transition-colors hover:bg-frame-2 aria-expanded:bg-frame-2"
        >
          <Avatar name={moi.nom} />
          <span className="hidden max-w-48 truncate text-sm font-semibold text-frame-fg md:block">{moi.nom}</span>
          <ChevronDown className="size-4 text-frame-muted" strokeWidth={1.75} aria-hidden />
          <span className="sr-only">Menu du compte</span>
        </button>
      )}
    >
      <div className="px-2 pt-1.5 pb-2">
        <p className="text-sm font-medium text-fg">{fiche.data?.client.nom ?? moi.nom}</p>
        <p className="text-sm text-fg-muted">
          {moi.identifiant}
          {fiche.data ? ` · ${fiche.data.client.code}` : ""}
        </p>
      </div>
      <MenuSeparator />
      <MenuItem icon={LogOut} onSelect={() => void deconnecter()}>
        Se déconnecter
      </MenuItem>
    </Menu>
  );
}

function Quantite({ id, valeur, libelle }: { id: string; valeur: number; libelle: string }) {
  const { changer } = usePanier();
  return (
    <div className="inline-flex h-10 items-center rounded-md border border-line-strong bg-surface">
      <button
        type="button"
        onClick={() => changer(id, valeur - 1)}
        disabled={valeur <= 1}
        aria-label={`Retirer une unité de ${libelle}`}
        className="inline-flex size-10 items-center justify-center text-fg-muted hover:text-fg disabled:opacity-40"
      >
        <Minus className="size-4" strokeWidth={2} aria-hidden />
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={QUANTITE_MAX}
        value={valeur}
        onChange={(e) => changer(id, Number(e.target.value))}
        aria-label={`Quantité de ${libelle}`}
        className="h-full w-14 border-x border-line bg-transparent text-center tabular-nums [appearance:textfield] focus-visible:outline-offset-0 [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button
        type="button"
        onClick={() => changer(id, valeur + 1)}
        disabled={valeur >= QUANTITE_MAX}
        aria-label={`Ajouter une unité de ${libelle}`}
        className="inline-flex size-10 items-center justify-center text-fg-muted hover:text-fg disabled:opacity-40"
      >
        <Plus className="size-4" strokeWidth={2} aria-hidden />
      </button>
    </div>
  );
}

function TiroirPanier() {
  const panier = usePanier();
  const envoyer = useEnvoyerCommande();
  const navigate = useNavigate();
  const [remarques, setRemarques] = useState("");

  function envoyerCommande() {
    envoyer.mutate(
      {
        remarques: remarques.trim(),
        lignes: panier.lignes.map((l) => ({ produit: l.produit.id, quantite_demandee: l.quantite })),
      },
      {
        onSuccess: (commande) => {
          panier.vider();
          setRemarques("");
          panier.fermer();
          void navigate({ to: "/espace-client/commandes/$id", params: { id: commande.id } });
        },
      },
    );
  }

  return (
    <Sheet
      open={panier.ouvert}
      onClose={panier.fermer}
      title="Votre panier"
      description={panier.nombre ? `${pluriel(panier.nombre, "produit", "produits")}. Les prix sont indicatifs.` : undefined}
      footer={
        panier.nombre ? (
          <div className="grid w-full gap-3">
            <div className="flex items-baseline justify-between">
              <span className="text-fg-muted">Total estimé</span>
              <span className="text-lg font-semibold text-fg tabular-nums">{formatFcfa(panier.total)}</span>
            </div>
            <Button variant="primary" size="lg" className="w-full" loading={envoyer.isPending} onClick={envoyerCommande}>
              Envoyer la commande
            </Button>
            <p className="text-sm text-fg-muted">
              Votre interlocuteur commercial vérifie puis valide la commande. Vous suivez ensuite son avancement dans « Mes commandes ».
            </p>
          </div>
        ) : null
      }
    >
      {panier.nombre === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          title="Votre panier est vide"
          action={
            <Link to="/espace-client/catalogue" onClick={panier.fermer} className={buttonClasses("secondary")}>
              Parcourir le catalogue
            </Link>
          }
        >
          Ajoutez des produits depuis le catalogue avec le bouton « Ajouter au panier ».
        </EmptyState>
      ) : (
        <div className="grid gap-4">
          <ErreurFormulaire message={envoyer.error ? envoyer.error.message : null} />
          <ul className="divide-y divide-line border-y border-line">
            {panier.lignes.map((l) => (
              <li key={l.produit.id} className="grid gap-2 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-fg">{l.produit.designation}</p>
                    <p className="text-sm text-fg-muted">
                      {[l.produit.forme, l.produit.dosage].filter(Boolean).join(" · ")} · {formatFcfa(l.produit.prix_unitaire)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Retirer ${l.produit.designation} du panier`}
                    onClick={() => panier.retirer(l.produit.id)}
                    className="-mt-1 -mr-2"
                  >
                    Retirer
                  </Button>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <Quantite id={l.produit.id} valeur={l.quantite} libelle={l.produit.designation} />
                  <span className="font-semibold text-fg tabular-nums">{formatFcfa(l.quantite * l.produit.prix_unitaire)}</span>
                </div>
              </li>
            ))}
          </ul>
          <TextField
            label="Message pour la DPCI (facultatif)"
            hint="Ex. : livrer le matin, précision sur un produit."
            value={remarques}
            maxLength={500}
            onChange={(e) => setRemarques(e.target.value)}
          />
        </div>
      )}
    </Sheet>
  );
}

/** Espace des pharmacies et structures de santé : catalogue, panier, suivi des commandes. */
export function EspaceClientLayout() {
  const moi = useMoi();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <PanierProvider compte={moi.id}>
      <div className="motif-croix flex min-h-dvh flex-col bg-canvas">
        <a
          href="#contenu"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[110] focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow-pop"
        >
          Aller au contenu
        </a>
        <header className="sticky top-0 z-30 bg-frame text-frame-fg">
          <div className="flex h-16 w-full items-center gap-6 px-4 sm:px-6 lg:px-8">
            <Link to="/espace-client" aria-label="DPCI, accueil de l’espace client" className="rounded-md">
              <Logo inverse />
            </Link>
            <Navigation className="hidden items-center gap-1 md:flex" />
            <div className="ml-auto flex items-center gap-2">
              <BasculeTheme surCadre />
              <BoutonPanier />
              <MenuCompte />
            </div>
          </div>
          <Navigation className="flex gap-1 overflow-x-auto border-t border-frame-line px-3 py-1.5 md:hidden" />
        </header>
        <main id="contenu" tabIndex={-1} className="w-full flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8">
          <div key={pathname} className="animate-[entree_240ms_cubic-bezier(0.2,0.8,0.2,1)]">
            <Outlet />
          </div>
        </main>
        <TiroirPanier />
      </div>
    </PanierProvider>
  );
}
