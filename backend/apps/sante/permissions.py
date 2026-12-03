from rest_framework.permissions import BasePermission, SAFE_METHODS


ROLES_PERSONNEL = {
    "ADMINISTRATEUR",
    "RESPONSABLE_COMMERCIAL",
    "MAGASINIER",
    "LIVREUR",
    "PHARMACIEN",
}
ROLES_GESTION_REFERENTIELS = {"ADMINISTRATEUR", "MAGASINIER", "PHARMACIEN"}


class PersonnelEtGestionReferentiels(BasePermission):
    """Lecture pour le personnel; écriture réservée aux rôles métier autorisés."""

    message = "Vous n'avez pas les droits nécessaires pour gérer les référentiels."

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.role not in ROLES_PERSONNEL:
            return False
        if request.method in SAFE_METHODS:
            return True
        return user.role in ROLES_GESTION_REFERENTIELS
