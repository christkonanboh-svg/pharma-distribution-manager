from datetime import timedelta
from django.db.models import Count,Sum
from django.utils import timezone
from rest_framework.decorators import api_view,permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from apps.commandes.models import Commande
from apps.stock.models import Lot
from apps.stock.serializers import LotSerializer
from apps.stock.services import stock_produit,etat_stock
from apps.sante.models import Produit
from apps.logistique.models import Livraison
from apps.logistique.serializers import LivraisonSerializer
from apps.commandes.serializers import CommandeSerializer
from apps.qualite.models import RappelLot
from apps.qualite.views import AlerteViewSet
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def tableau_de_bord(request):
    if request.user.role=="CLIENT": return Response({"detail":"Tableau de bord interne."},status=403)
    today=timezone.localdate(); qs=Commande.objects.all()
    # Un livreur ne voit que les commandes de ses propres tournées.
    if request.user.role=="LIVREUR": qs=qs.filter(livraisons__livreur=request.user).distinct()
    commandes=list(qs.select_related("client","cree_par","preparateur").prefetch_related("lignes__produit").order_by("-date_commande")[:8])
    lots=list(Lot.objects.filter(statut="DISPONIBLE",date_peremption__gte=today,date_peremption__lte=today+timedelta(days=90)).select_related("produit","fournisseur").order_by("date_peremption")[:8])
    deliveries=Livraison.objects.filter(livreur=request.user) if request.user.role=="LIVREUR" else Livraison.objects.filter(statut__in=["EN_ATTENTE","EN_COURS"])
    active_alerts=0
    for p in Produit.objects.filter(actif=True):
        if stock_produit(p)<p.seuil_stock_minimal: active_alerts+=1
    active_alerts+=Lot.objects.filter(statut="DISPONIBLE",date_peremption__gte=today,date_peremption__lte=today+timedelta(days=90)).count()
    stock_counts={"en_stock":0,"sous_seuil":0,"rupture":0,"critiques":[],"valeur_stock":0}
    for p in Produit.objects.filter(actif=True):
        e=etat_stock(p); qty=stock_produit(p); stock_counts["en_stock" if e=="EN_STOCK" else "sous_seuil" if e=="SOUS_SEUIL" else "rupture"]+=1
        stock_counts["valeur_stock"]+=qty*p.prix_unitaire
        if e!="EN_STOCK": stock_counts["critiques"].append({"id":str(p.id),"code":p.code,"designation":p.designation,"dosage":p.dosage,"stock_disponible":stock_produit(p),"seuil_stock_minimal":p.seuil_stock_minimal,"etat_stock":e})
    activity=[]
    for i in range(13,-1,-1):
        day=today-timedelta(days=i); dayqs=qs.filter(date_commande__date=day); activity.append({"jour":day,"commandes":dayqs.count(),"montant":dayqs.aggregate(v=Sum("montant_total"))["v"] or 0})
    statuses=["BROUILLON","VALIDEE","EN_PREPARATION","PRETE","EXPEDIEE","LIVREE"]
    repart=[{"statut":s,"n":qs.filter(statut=s).count()} for s in statuses]
    peremption=[{"code":"CONFORME","n":0},{"code":"A_SURVEILLER","n":0},{"code":"PERIME","n":0}]
    for lot in Lot.objects.all():
        if lot.statut!="DISPONIBLE": continue
        days=(lot.date_peremption-today).days; peremption[2 if days<0 else 1 if days<90 else 0]["n"]+=1
    return Response({"indicateurs":{"brouillons":qs.filter(statut="BROUILLON").count(),"a_preparer":qs.filter(statut__in=["VALIDEE","EN_PREPARATION"]).count(),"pretes":qs.filter(statut="PRETE").count(),"en_livraison":qs.filter(statut__in=["EXPEDIEE"]).count(),"alertes_actives":active_alerts,"rappels_en_cours":RappelLot.objects.filter(statut="EN_COURS").count()},"dernieres_commandes":CommandeSerializer(commandes,many=True).data,"lots_a_surveiller":LotSerializer(lots,many=True).data,"mes_livraisons":LivraisonSerializer(deliveries.select_related("commande__client","livreur")[:8],many=True).data,"activite":activity,"stock":stock_counts,"livrees_7j":Livraison.objects.filter(statut="LIVREE",date_livraison__date__gte=today-timedelta(days=6)).count(),"repartition":{"commandes":repart,"peremption":peremption}})
