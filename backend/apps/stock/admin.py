from django.contrib import admin
from .models import Lot, MouvementStock, Inventaire, LigneInventaire

@admin.register(Lot)
class LotAdmin(admin.ModelAdmin):
    list_display = ("numero_lot", "produit", "fournisseur", "date_peremption", "statut")
    list_filter = ("statut", "date_peremption")
    search_fields = ("numero_lot", "produit__designation")

@admin.register(MouvementStock)
class MouvementAdmin(admin.ModelAdmin):
    list_display = ("date_mouvement", "lot", "type", "quantite", "utilisateur")
    readonly_fields = [f.name for f in MouvementStock._meta.fields]
    def has_add_permission(self, request): return False
    def has_view_permission(self, request, obj=None): return request.user.is_active
    def has_change_permission(self, request, obj=None): return False
    def has_delete_permission(self, request, obj=None): return False

admin.site.register(Inventaire)
admin.site.register(LigneInventaire)
