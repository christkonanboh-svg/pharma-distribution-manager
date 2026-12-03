from django.contrib import admin
from django.urls import include,path
from rest_framework.routers import DefaultRouter
from apps.utilisateurs.views import UtilisateurViewSet,connexion,deconnexion,moi
from apps.sante.views import ProduitViewSet,ClientViewSet,FournisseurViewSet
from apps.sante.client_views import espace_moi,catalogue,commandes_client,commande_client_detail,annuler_commande_client
from apps.stock.views import LotViewSet,receptionner,inventaire
from apps.commandes.views import CommandeViewSet,disponibilite
from apps.logistique.views import LivraisonViewSet,TourneeViewSet,livreurs
from apps.qualite.views import AlerteViewSet,RappelViewSet,fiche_tracabilite,export_tracabilite_csv,tracabilite_client
from apps.tableau_de_bord.views import tableau_de_bord
from apps.tableau_de_bord.reports import rapport_ventes,rapport_pertes
from apps.common.views import accueil, health
router=DefaultRouter(trailing_slash=False)
router.register("utilisateurs",UtilisateurViewSet,basename="utilisateur")
router.register("produits",ProduitViewSet,basename="produit")
router.register("clients",ClientViewSet,basename="client")
router.register("fournisseurs",FournisseurViewSet,basename="fournisseur")
router.register("lots",LotViewSet,basename="lot")
router.register("commandes",CommandeViewSet,basename="commande")
router.register("livraisons",LivraisonViewSet,basename="livraison")
router.register("tournees",TourneeViewSet,basename="tournee")
router.register("alertes",AlerteViewSet,basename="alerte")
router.register("rappels",RappelViewSet,basename="rappel")
urlpatterns=[
 path("",accueil),
 path("admin/",admin.site.urls),path("api/health/",health),
 path("api/auth/connexion",connexion),path("api/auth/moi",moi),path("api/auth/deconnexion",deconnexion),
 path("api/commandes/disponibilite",disponibilite),path("api/receptions",receptionner),path("api/inventaires",inventaire),path("api/livreurs",livreurs),
 path("api/",include(router.urls)),path("api/tracabilite/lots/<uuid:lot_id>",fiche_tracabilite),path("api/tracabilite/lots/<uuid:lot_id>/export.csv",export_tracabilite_csv),path("api/tracabilite/clients/<uuid:client_id>",tracabilite_client),path("api/tableau-de-bord",tableau_de_bord),path("api/rapports/ventes",rapport_ventes),path("api/rapports/pertes",rapport_pertes),
 path("api/client/moi",espace_moi),path("api/client/catalogue",catalogue),path("api/client/commandes",commandes_client),path("api/client/commandes/<uuid:pk>",commande_client_detail),path("api/client/commandes/<uuid:pk>/annuler",annuler_commande_client),
]
