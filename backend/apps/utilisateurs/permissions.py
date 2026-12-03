from rest_framework.permissions import BasePermission, SAFE_METHODS

class EstAdministrateur(BasePermission):
    message = "Seul un administrateur peut gérer les comptes utilisateurs."
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role == "ADMINISTRATEUR")

class EstPersonnel(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role != "CLIENT")
