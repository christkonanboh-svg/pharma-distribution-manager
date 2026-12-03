import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { RotateCw, ShieldX, TriangleAlert } from "lucide-react";
import { useMoi } from "@/app/session";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ecranDAccueil } from "@/domain/permissions";
import { role } from "@/domain/roles";

/** Levée par la garde quand le rôle connecté n'a pas accès à l'écran (RG-10). */
export class AccesRefuse extends Error {
  constructor() {
    super("Accès refusé");
    this.name = "AccesRefuse";
  }
}

function AccesRefusePage() {
  const moi = useMoi();
  const accueil = ecranDAccueil(moi.role) ?? "/";
  return (
    <Card>
      <EmptyState
        icon={ShieldX}
        title="Accès réservé"
        action={
          <Link to={accueil} className={buttonClasses("secondary")}>
            Retour à l’accueil
          </Link>
        }
      >
        Votre rôle ({role[moi.role].label}) ne donne pas accès à cet écran.
      </EmptyState>
    </Card>
  );
}

/** Erreur dans un écran : la barre latérale et l'en-tête restent en place. */
export function ErreurPage({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  if (error instanceof AccesRefuse) return <AccesRefusePage />;
  return (
    <Card>
      <EmptyState
        icon={TriangleAlert}
        title="Cet écran n’a pas pu s’afficher"
        action={
          <Button
            icon={RotateCw}
            onClick={() => {
              reset();
              void router.invalidate();
            }}
          >
            Réessayer
          </Button>
        }
      >
        {(error instanceof Error && error.message) || "Une erreur inattendue est survenue."}
      </EmptyState>
    </Card>
  );
}
