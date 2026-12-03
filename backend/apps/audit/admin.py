from django.contrib import admin
from .models import JournalAction

@admin.register(JournalAction)
class JournalActionAdmin(admin.ModelAdmin):
    list_display = ("date_action", "utilisateur", "action", "entite", "adresse_ip")
    list_filter = ("action", "entite")
    search_fields = ("utilisateur__identifiant", "entite_id")
    readonly_fields = [f.name for f in JournalAction._meta.fields]
    def has_add_permission(self, request): return False
    def has_view_permission(self, request, obj=None): return request.user.is_active
    def has_change_permission(self, request, obj=None): return False
    def has_delete_permission(self, request, obj=None): return False
