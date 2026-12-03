from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import Utilisateur

@admin.register(Utilisateur)
class UtilisateurAdmin(UserAdmin):
    ordering = ("identifiant",)
    readonly_fields = ("last_login", "date_creation")
    list_display = ("identifiant", "nom", "email", "role", "statut", "is_staff")
    search_fields = ("identifiant", "nom", "email")
    fieldsets = (
        (None, {"fields": ("identifiant", "password")}),
        ("Identité", {"fields": ("nom", "email", "role", "fonction", "statut", "client_id")}),
        ("Permissions", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Dates", {"fields": ("last_login", "date_creation")}),
    )
    add_fieldsets = ((None, {"classes": ("wide",), "fields": ("identifiant", "nom", "email", "role", "password1", "password2")}),)
    filter_horizontal = ("groups", "user_permissions")
