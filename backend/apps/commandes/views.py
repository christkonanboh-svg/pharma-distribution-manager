from django.db import transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework import viewsets,status
from rest_framework.decorators import api_view,permission_classes,action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError,PermissionDenied
from apps.common.permissions import Personnel
from apps.sante.models import Client,Produit
from apps.stock.models import Lot,MouvementStock
from apps.stock.services import quantite_disponible_lot,prelever_fefo,stock_produit
from .models import Commande,LigneCommande,ReservationStock
from .serializers import CommandeSerializer
from apps.logistique.models import Prelevement,Livraison,LivraisonPrelevement
class CommandeViewSet(viewsets.ModelViewSet):
    queryset=Commande.objects.select_related("client","cree_par","preparateur").prefetch_related("lignes__produit").all(); serializer_class=CommandeSerializer; permission_classes=[Personnel]; http_method_names=["get","post","patch","head","options"]
    search_fields=["numero","client__nom"]; ordering_fields=["date_commande","numero","montant_total"]
    def get_queryset(self):
        qs=super().get_queryset(); s=self.request.query_params.get("statut"); c=self.request.query_params.get("client")
        if s:
            statuts=[x.strip() for x in s.split(",") if x.strip()]
            if statuts: qs=qs.filter(statut__in=statuts)
        if c: qs=qs.filter(client_id=c)
        if self.request.user.role=="LIVREUR": qs=qs.filter(livraisons__livreur=self.request.user).distinct()
        if self.request.user.role=="CLIENT": qs=qs.filter(client_id=self.request.user.client_id)
        return qs
    def perform_create(self,serializer):
        if self.request.user.role not in ("ADMINISTRATEUR","RESPONSABLE_COMMERCIAL"): raise PermissionDenied()
        serializer.save()
    def perform_update(self,serializer):
        if self.request.user.role not in ("ADMINISTRATEUR","RESPONSABLE_COMMERCIAL"): raise PermissionDenied()
        if self.get_object().statut!="BROUILLON": raise ValidationError("Commande non modifiable après validation.")
        serializer.save()
    @action(detail=True,methods=["post"])
    def valider(self,request,pk=None):
        if request.user.role not in ("RESPONSABLE_COMMERCIAL","PHARMACIEN"): raise PermissionDenied()
        with transaction.atomic():
            c=Commande.objects.select_for_update().get(pk=pk)
            if c.statut!="BROUILLON": raise ValidationError("Seule une commande brouillon peut être validée.")
            for line in c.lignes.select_related("produit"):
                allocations,rest=prelever_fefo(line.produit,line.quantite_demandee,lock=True); reserved=sum(q for _,q in allocations)
                line.quantite_reservee=reserved; line.save(update_fields=["quantite_reservee"])
                for lot,q in allocations: ReservationStock.objects.create(ligne=line,lot=lot,quantite=q)
            c.statut="VALIDEE"; c.date_validation=timezone.now(); c.save(update_fields=["statut","date_validation"])
        return Response(CommandeSerializer(c).data)
    @action(detail=True,methods=["post"])
    def annuler(self,request,pk=None):
        if request.user.role not in ("ADMINISTRATEUR","RESPONSABLE_COMMERCIAL"): raise PermissionDenied()
        with transaction.atomic():
            c=Commande.objects.select_for_update().get(pk=pk)
            if c.statut not in ("BROUILLON","VALIDEE"): raise ValidationError("Annulation impossible après le début de la préparation.")
            c.liberer_reservations();
        return Response(CommandeSerializer(c).data)
    @action(detail=True,methods=["post"])
    def preparer(self,request,pk=None):
        if request.user.role not in ("MAGASINIER","PHARMACIEN"): raise PermissionDenied()
        with transaction.atomic():
            c=Commande.objects.select_for_update().get(pk=pk)
            if c.statut!="VALIDEE": raise ValidationError("La commande doit être validée.")
            c.statut="EN_PREPARATION"; c.preparateur=request.user; c.save(update_fields=["statut","preparateur"])
        return Response(CommandeSerializer(c).data)
    @action(detail=True,methods=["get"])
    def preparation(self,request,pk=None):
        if request.user.role=="CLIENT": raise PermissionDenied()
        c=self.get_object(); pre=[]; rel=[]
        for line in c.lignes.select_related("produit"):
            reserved=list(line.reservations.filter(active=True).select_related("lot"))
            for r in reserved: pre.append({"ligne":str(line.id),"produit_designation":line.produit.designation,"lot":str(r.lot_id),"numero_lot":r.lot.numero_lot,"date_peremption":r.lot.date_peremption,"emplacement":r.lot.emplacement,"quantite":r.quantite})
            if c.statut in ("PRETE","EXPEDIEE","LIVREE"):
                for r in Prelevement.objects.filter(ligne=line,confirme=True).select_related("lot"):
                    pre.append({"ligne":str(line.id),"produit_designation":line.produit.designation,"lot":str(r.lot_id),"numero_lot":r.lot.numero_lot,"date_peremption":r.lot.date_peremption,"emplacement":r.lot.emplacement,"quantite":r.quantite})
            missing=line.quantite_demandee-line.quantite_reservee
            if missing>0: rel.append({"ligne":str(line.id),"produit_designation":line.produit.designation,"quantite":missing})
        return Response({"commande":str(c.id),"confirme":c.statut in ("PRETE","EXPEDIEE","LIVREE"),"prelevements":pre,"reliquats":rel})
    @action(detail=True,methods=["post"],url_path="confirmer-preparation")
    def confirmer_preparation(self,request,pk=None):
        if request.user.role not in ("MAGASINIER","PHARMACIEN"): raise PermissionDenied()
        with transaction.atomic():
            c=Commande.objects.select_for_update().get(pk=pk)
            if c.statut!="EN_PREPARATION": raise ValidationError("La commande n'est pas en préparation.")
            for line in c.lignes.select_related("produit"):
                served=0
                for r in line.reservations.filter(active=True).select_related("lot"):
                    lot=Lot.objects.select_for_update().get(pk=r.lot_id)
                    if lot.date_peremption<timezone.localdate() or lot.statut!="DISPONIBLE": raise ValidationError({"detail":f"Lot {lot.numero_lot} non vendable."})
                    from apps.stock.services import quantite_physique, reservations_actives
                    remaining_reserved=reservations_actives(lot)-r.quantite
                    if quantite_physique(lot)-r.quantite < remaining_reserved: raise ValidationError("Stock insuffisant pour confirmer la préparation.")
                    Prelevement.objects.create(ligne=line,lot=lot,quantite=r.quantite,confirme=True)
                    MouvementStock.objects.create(lot=lot,type="SORTIE",quantite=r.quantite,motif=f"Préparation commande {c.numero}",reference=c.numero,utilisateur=request.user)
                    r.active=False; r.save(update_fields=["active"]); served+=r.quantite
                line.quantite_servie=served; line.save(update_fields=["quantite_servie"])
            c.statut="PRETE"; c.save(update_fields=["statut"])
        return Response(CommandeSerializer(c).data)
    @action(detail=True,methods=["post"])
    def expedier(self,request,pk=None):
        if request.user.role not in ("ADMINISTRATEUR","MAGASINIER"): raise PermissionDenied()
        with transaction.atomic():
            c=Commande.objects.select_for_update().get(pk=pk)
            if c.statut!="PRETE": raise ValidationError("La commande doit être prête.")
            livreur_id=request.data.get("livreur")
            from apps.utilisateurs.models import Utilisateur
            livreur=Utilisateur.objects.filter(pk=livreur_id,role="LIVREUR",statut="ACTIF").first()
            if not livreur: raise ValidationError({"livreur":"Livreur actif introuvable."})
            l=Livraison.objects.create(commande=c,livreur=livreur,statut="EN_COURS")
            for p in Prelevement.objects.filter(ligne__commande=c,confirme=True): LivraisonPrelevement.objects.create(livraison=l,prelevement=p,quantite=p.quantite)
            c.statut="EXPEDIEE"; c.save(update_fields=["statut"])
        from apps.logistique.serializers import LivraisonSerializer
        return Response(LivraisonSerializer(l).data,status=201)

@api_view(["POST"])
@permission_classes([IsAuthenticated])
def disponibilite(request):
    if request.user.role=="CLIENT": raise PermissionDenied()
    result=[]
    for line in request.data.get("lignes",[]):
        try: p=Produit.objects.get(pk=line["produit"]); q=int(line["quantite_demandee"])
        except Exception: raise ValidationError({"lignes":"Produit ou quantité invalide."})
        result.append({"produit":str(p.id),"demande":q,"disponible":stock_produit(p)})
    return Response(result)
