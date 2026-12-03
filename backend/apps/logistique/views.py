from django.db import transaction
from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import api_view,permission_classes,action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied,ValidationError
from apps.utilisateurs.models import Utilisateur
from apps.common.permissions import Personnel
from apps.commandes.models import Commande
from apps.stock.models import MouvementStock
from apps.stock.services import quantite_physique
from .models import Livraison,RetourLivraison,Tournee
from .serializers import LivraisonSerializer,TourneeSerializer
class LivraisonViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes=[Personnel]
    queryset=Livraison.objects.select_related("commande__client","livreur").all(); serializer_class=LivraisonSerializer; search_fields=["commande__numero","commande__client__nom"]; ordering_fields=["date_depart","date_livraison"]
    def get_queryset(self):
        qs=super().get_queryset()
        if self.request.user.role=="LIVREUR": qs=qs.filter(livreur=self.request.user)
        s=self.request.query_params.get("statut")
        return qs.filter(statut=s) if s else qs
    @action(detail=True,methods=["post"])
    def livrer(self,request,pk=None):
        l=self.get_object()
        if request.user.role not in ("ADMINISTRATEUR","LIVREUR") or (request.user.role=="LIVREUR" and l.livreur_id!=request.user.id): raise PermissionDenied()
        with transaction.atomic():
            l=Livraison.objects.select_for_update().select_related("commande").get(pk=l.pk)
            if l.statut!="EN_COURS": raise ValidationError("Cette livraison n'est pas en cours.")
            l.statut="LIVREE"; l.date_livraison=timezone.now(); l.remarques=request.data.get("remarques",l.remarques); l.save()
            c=l.commande; c.statut="LIVREE"; c.save(update_fields=["statut"])
        return Response(LivraisonSerializer(l).data)
    @action(detail=True,methods=["post"])
    def retourner(self,request,pk=None):
        l=self.get_object()
        if request.user.role not in ("ADMINISTRATEUR","LIVREUR","MAGASINIER"): raise PermissionDenied()
        if request.user.role=="LIVREUR" and l.livreur_id!=request.user.id: raise PermissionDenied()
        if l.statut not in ("EN_ATTENTE","EN_COURS"): raise ValidationError("Cette livraison est déjà clôturée.")
        motif=(request.data.get("remarques") or "").strip()
        decision=request.data.get("decision","QUARANTAINE")
        if not motif: raise ValidationError({"remarques":"Le motif du retour est obligatoire."})
        if decision not in ("QUARANTAINE","REMISE_EN_STOCK","RETRAIT"): raise ValidationError({"decision":"Décision invalide."})
        with transaction.atomic():
            l=Livraison.objects.select_for_update().get(pk=l.pk)
            if l.statut!="EN_COURS": raise ValidationError("Cette livraison n'est pas en cours.")
            for lp in l.lignes_livraison.select_related("prelevement__lot"):
                p=lp.prelevement; lot=p.lot
                RetourLivraison.objects.create(livraison=l,lot=lot,quantite=lp.quantite,motif=motif,decision=decision,remise_en_stock=(decision=="REMISE_EN_STOCK"))
                MouvementStock.objects.create(lot=lot,type="RETOUR",quantite=lp.quantite,motif=motif,reference=str(l.id),utilisateur=request.user)
                if decision=="REMISE_EN_STOCK" and lot.date_peremption<timezone.localdate(): raise ValidationError("Un lot périmé ne peut pas être remis en stock.")
                if decision=="REMISE_EN_STOCK": lot.statut="DISPONIBLE"
                elif decision=="RETRAIT":
                    lot.statut="RETIRE"
                    MouvementStock.objects.create(lot=lot,type="RETRAIT",quantite=lp.quantite,motif=motif,reference=str(l.id),utilisateur=request.user)
                else: lot.statut="QUARANTAINE"
                lot.save(update_fields=["statut"])
            l.statut="RETOURNEE"; l.date_livraison=timezone.now(); l.remarques=motif; l.save()
            l.commande.statut="EXPEDIEE"; l.commande.save(update_fields=["statut"])
        return Response(LivraisonSerializer(l).data)
    @action(detail=True,methods=["get"],url_path="bon")
    def bon(self,request,pk=None):
        l=self.get_object(); rows=[]
        for lp in l.lignes_livraison.select_related("prelevement__ligne__produit","prelevement__lot"):
            p=lp.prelevement; rows.append({"produit":p.ligne.produit.designation,"code":p.ligne.produit.code,"lot":p.lot.numero_lot,"date_peremption":p.lot.date_peremption,"quantite":lp.quantite})
        return Response({"livraison":str(l.id),"commande":l.commande.numero,"client":l.commande.client.nom,"adresse":l.commande.client.adresse,"livreur":l.livreur.nom,"date_depart":l.date_depart,"statut":l.statut,"lignes":rows})

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def livreurs(request):
    if request.user.role=="CLIENT": raise PermissionDenied()
    return Response(list(Utilisateur.objects.filter(role="LIVREUR",statut="ACTIF").values("id","nom")))


class TourneeViewSet(viewsets.ModelViewSet):
    queryset=Tournee.objects.select_related("livreur").prefetch_related("livraisons").all(); serializer_class=TourneeSerializer
    http_method_names=["get","post","patch","head","options"]
    def get_queryset(self):
        qs=super().get_queryset()
        if self.request.user.role=="LIVREUR": qs=qs.filter(livreur=self.request.user)
        return qs
    def get_permissions(self):
        from rest_framework.permissions import BasePermission
        class TourneePermission(BasePermission):
            def has_permission(_,req,view):
                if not req.user.is_authenticated: return False
                if req.method in ("GET","HEAD","OPTIONS"): return req.user.role in ("ADMINISTRATEUR","RESPONSABLE_COMMERCIAL","MAGASINIER","LIVREUR")
                if getattr(view,"action",None) in ("demarrer","terminer"): return req.user.role in ("ADMINISTRATEUR","LIVREUR")
                return req.user.role in ("ADMINISTRATEUR","RESPONSABLE_COMMERCIAL","MAGASINIER")
        return [TourneePermission()]
    def perform_create(self,serializer):
        if self.request.user.role not in ("ADMINISTRATEUR","RESPONSABLE_COMMERCIAL","MAGASINIER"): raise PermissionDenied()
        serializer.save()

    @action(detail=True,methods=["post"],url_path="demarrer")
    def demarrer(self,request,pk=None):
        tournee=self.get_object()
        if request.user.role=="LIVREUR" and tournee.livreur_id!=request.user.id: raise PermissionDenied()
        if tournee.statut!="PLANIFIEE": raise ValidationError("Cette tournée n'est pas planifiée.")
        tournee.statut="EN_COURS"; tournee.save(update_fields=["statut"])
        return Response(TourneeSerializer(tournee).data)

    @action(detail=True,methods=["post"],url_path="terminer")
    def terminer(self,request,pk=None):
        tournee=self.get_object()
        if request.user.role=="LIVREUR" and tournee.livreur_id!=request.user.id: raise PermissionDenied()
        if tournee.statut!="EN_COURS": raise ValidationError("Cette tournée n'est pas en cours.")
        if tournee.livraisons.exclude(statut__in=("LIVREE","RETOURNEE")).exists(): raise ValidationError("Toutes les livraisons doivent être clôturées avant de terminer la tournée.")
        tournee.statut="TERMINEE"; tournee.save(update_fields=["statut"])
        return Response(TourneeSerializer(tournee).data)
