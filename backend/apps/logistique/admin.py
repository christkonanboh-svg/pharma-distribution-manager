from django.contrib import admin
from .models import Livraison,Prelevement,RetourLivraison,LivraisonPrelevement,Tournee,LigneTournee
admin.site.register(Livraison)
admin.site.register(Prelevement)
admin.site.register(RetourLivraison)
admin.site.register(LivraisonPrelevement)
admin.site.register(Tournee)
admin.site.register(LigneTournee)
