from django.contrib import admin
from .models import Commande,LigneCommande,ReservationStock
class LigneInline(admin.TabularInline): model=LigneCommande; extra=0; readonly_fields=("produit","quantite_demandee","quantite_reservee","quantite_servie","prix_unitaire")
@admin.register(Commande)
class CommandeAdmin(admin.ModelAdmin): list_display=("numero","client","date_commande","statut","montant_total"); list_filter=("statut","date_commande"); search_fields=("numero","client__nom"); inlines=[LigneInline]
admin.site.register(ReservationStock)
