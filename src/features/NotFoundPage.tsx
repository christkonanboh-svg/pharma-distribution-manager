import { Link } from "@tanstack/react-router";
import { MapPinOff } from "lucide-react";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

export function NotFoundPage() {
  return (
    <Card>
      <EmptyState
        icon={MapPinOff}
        title="Page introuvable"
        action={
          <Link to="/tableau-de-bord" className={buttonClasses("secondary")}>
            Retour au tableau de bord
          </Link>
        }
      >
        L’adresse demandée ne correspond à aucun écran.
      </EmptyState>
    </Card>
  );
}
