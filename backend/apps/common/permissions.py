from rest_framework.permissions import BasePermission
class RolesAutorises(BasePermission):
    roles=()
    def has_permission(self,request,view):
        return bool(request.user and request.user.is_authenticated and request.user.role in self.roles)
class Personnel(BasePermission):
    def has_permission(self,request,view): return bool(request.user and request.user.is_authenticated and request.user.role!="CLIENT")
