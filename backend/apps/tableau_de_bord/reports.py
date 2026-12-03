from datetime import date
from django.db.models import Sum,Count,F,BigIntegerField,ExpressionWrapper
from django.utils.dateparse import parse_date
from rest_framework.decorators import api_view,permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied,ValidationError
from apps.commandes.models import Commande,LigneCommande
from apps.stock.models import MouvementStock

def periode(request):
    debut=parse_date(request.query_params.get("debut","")) if request.query_params.get("debut") else date.min
    fin=parse_date(request.query_params.get("fin","")) if request.query_params.get("fin") else date.max
    if not debut or not fin or debut>fin: raise ValidationError("Période invalide. Utilisez debut et fin au format AAAA-MM-JJ.")
    return debut,fin
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def rapport_ventes(request):
    if request.user.role not in ("ADMINISTRATEUR","RESPONSABLE_COMMERCIAL","PHARMACIEN"): raise PermissionDenied()
    debut,fin=periode(request); lignes=LigneCommande.objects.filter(commande__statut="LIVREE",commande__date_commande__date__range=(debut,fin))
    produits=lignes.values("produit__id","produit__code","produit__designation").annotate(quantite=Sum("quantite_servie"),montant=Sum(ExpressionWrapper(F("quantite_servie")*F("prix_unitaire"),output_field=BigIntegerField())))
    clients=Commande.objects.filter(statut="LIVREE",date_commande__date__range=(debut,fin)).values("client__id","client__nom").annotate(commandes=Count("id"),montant=Sum("montant_total"))
    return Response({"debut":debut,"fin":fin,"produits":list(produits),"clients":list(clients),"commandes":Commande.objects.filter(statut="LIVREE",date_commande__date__range=(debut,fin)).count()})
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def rapport_pertes(request):
    if request.user.role not in ("ADMINISTRATEUR","PHARMACIEN"): raise PermissionDenied()
    debut,fin=periode(request); qs=MouvementStock.objects.filter(type="RETRAIT",date_mouvement__date__range=(debut,fin)).select_related("lot__produit")
    rows=[{"lot":str(m.lot_id),"numero_lot":m.lot.numero_lot,"produit":m.lot.produit.designation,"quantite":abs(m.quantite),"motif":m.motif,"date":m.date_mouvement,"type":"RETRAIT"} for m in qs]
    from apps.stock.models import Lot
    from django.db.models import Q
    for lot in Lot.objects.filter(date_peremption__range=(debut,fin)).filter(Q(statut="PERIME") | Q(statut="DISPONIBLE",date_peremption__lt=__import__("django.utils.timezone",fromlist=["localdate"]).localdate())).select_related("produit"):
        rows.append({"lot":str(lot.id),"numero_lot":lot.numero_lot,"produit":lot.produit.designation,"quantite":max(0,__import__("apps.stock.services",fromlist=["quantite_physique"]).quantite_physique(lot)),"motif":"Péremption","date":lot.date_peremption,"type":"PEREMPTION"})
    return Response({"debut":debut,"fin":fin,"quantite_totale":sum(r["quantite"] for r in rows),"pertes":rows})
