import type { NavEntry } from "@/app/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

/** Écran réservé : la route existe déjà, son contenu arrive dans une phase suivante. */
export function PlaceholderPage({ entry }: { entry: NavEntry }) {
  return (
    <>
      <PageHeader title={entry.label} description={`Cahier des charges : ${entry.besoins}`} />
      <Card>
        <EmptyState icon={entry.icon} title={`Prévu en phase ${entry.phase}`}>
          Cet écran sera construit sur le contrat d’API et le jeu de données de démonstration.
        </EmptyState>
      </Card>
    </>
  );
}
