import { Button } from "@/components/ui/Button";

interface Props {
  formId: string;
  enCours: boolean;
  onClose: () => void;
  libelle: string;
}

/** Pied de fiche : en bas quand le formulaire est court, collé au bas quand il défile. */
export function PiedFiche({ formId, enCours, onClose, libelle }: Props) {
  return (
    <div className="sticky bottom-0 -mx-5 mt-auto -mb-5 flex justify-end gap-2 border-t border-line bg-surface px-5 py-3">
      <Button onClick={onClose} disabled={enCours}>
        Annuler
      </Button>
      <Button type="submit" form={formId} variant="primary" loading={enCours}>
        {libelle}
      </Button>
    </div>
  );
}
