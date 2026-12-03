from rest_framework.decorators import api_view,permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied,ValidationError
from rest_framework.pagination import PageNumberPagination
from .models import Client,Produit
from .serializers import ClientSerializer
from apps.commandes.models import Commande
from apps.commandes.serializers import CommandeSerializer
from apps.logistique.serializers import LivraisonSerializer
from apps.stock.services import etat_stock

def client_lie(user):
    if user.role!="CLIENT" or not user.client_id: raise PermissionDenied("Aucune fiche client n'est liée à ce compte.")
    c=Client.objects.filter(pk=user.client_id,actif=True).first()
    if not c: raise PermissionDenied("Fiche client inactive ou introuvable.")
    return c
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def espace_moi(request):
    c=client_lie(request.user); interlocuteur=__import__("apps.utilisateurs.models",fromlist=["Utilisateur"]).Utilisateur.objects.filter(role="RESPONSABLE_COMMERCIAL",statut="ACTIF").order_by("nom").first()
    return Response({"client":ClientSerializer(c).data,"interlocuteur":{"nom":interlocuteur.nom,"email":interlocuteur.email} if interlocuteur else None})
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def catalogue(request):
    if request.user.role!="CLIENT": raise PermissionDenied()
    qs=Produit.objects.filter(actif=True).order_by("designation"); search=request.query_params.get("search")
    if search: qs=qs.filter(designation__icontains=search) | qs.filter(code__icontains=search)
    data=[{"id":str(p.id),"code":p.code,"designation":p.designation,"forme":p.forme,"dosage":p.dosage,"categorie":p.categorie,"prix_unitaire":p.prix_unitaire,"disponibilite":etat_stock(p)} for p in qs]
    paginator=PageNumberPagination(); paginator.page_size=20; page=paginator.paginate_queryset(data,request); return paginator.get_paginated_response(page)
@api_view(["GET","POST"])
@permission_classes([IsAuthenticated])
def commandes_client(request):
    c=client_lie(request.user)
    if request.method=="GET":
        qs=Commande.objects.filter(client=c).select_related("client","cree_par","preparateur").prefetch_related("lignes__produit")
        paginator=PageNumberPagination(); paginator.page_size=20; page=paginator.paginate_queryset(qs,request); return paginator.get_paginated_response(CommandeSerializer(page,many=True).data)
    data={"client":str(c.id),"remarques":request.data.get("remarques",""),"lignes":request.data.get("lignes",[])}
    from rest_framework.test import APIRequestFactory
    from apps.commandes.serializers import CommandeSerializer
    s=CommandeSerializer(data=data,context={"request":request}); s.is_valid(raise_exception=True); obj=s.save(); return Response(CommandeSerializer(obj).data,status=201)
@api_view(["GET","POST"])
@permission_classes([IsAuthenticated])
def commande_client_detail(request,pk):
    c=client_lie(request.user); obj=Commande.objects.filter(pk=pk,client=c).select_related("client","cree_par","preparateur").prefetch_related("lignes__produit","livraisons__livreur").first()
    if not obj: raise ValidationError("Commande introuvable.")
    if request.method=="POST":
        if obj.statut not in ("BROUILLON","VALIDEE"): raise ValidationError("Cette commande ne peut plus être annulée.")
        obj.statut="ANNULEE"; obj.save(update_fields=["statut"]); obj.liberer_reservations()
    livraison=obj.livraisons.order_by("-date_depart").first()
    return Response({"commande":CommandeSerializer(obj).data,"livraison":LivraisonSerializer(livraison).data if livraison else None})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def annuler_commande_client(request,pk):
    c=client_lie(request.user)
    obj=Commande.objects.filter(pk=pk,client=c).first()
    if not obj: raise ValidationError("Commande introuvable.")
    if obj.statut not in ("BROUILLON","VALIDEE"): raise ValidationError("Cette commande ne peut plus être annulée.")
    obj.liberer_reservations()
    return Response(CommandeSerializer(obj).data)
