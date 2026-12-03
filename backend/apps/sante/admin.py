from django.contrib import admin
from .models import Produit,Fournisseur,Client
@admin.register(Produit)
class ProduitAdmin(admin.ModelAdmin): list_display=("code","designation","forme","dosage","categorie","prix_unitaire","seuil_stock_minimal","actif"); list_filter=("categorie","actif"); search_fields=("code","designation","categorie")
@admin.register(Fournisseur)
class FournisseurAdmin(admin.ModelAdmin): list_display=("code","nom","contact","telephone","email","actif"); search_fields=("code","nom","telephone"); filter_horizontal=("produits",)
@admin.register(Client)
class ClientAdmin(admin.ModelAdmin): list_display=("code","nom","type","telephone","email","actif"); list_filter=("type","actif"); search_fields=("code","nom","telephone")
