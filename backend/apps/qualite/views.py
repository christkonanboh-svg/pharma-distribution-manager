from datetime import timedelta
from django.db import transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import api_view,permission_classes,action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied,ValidationError
from rest_framework import serializers
from apps.stock.models import Lot,MouvementStock
from apps.stock.serializers import LotSerializer,MouvementSerializer
from apps.stock.services import quantite_physique,stock_produit
from apps.sante.models import Produit
from apps.commandes.models import Commande,LigneCommande
from apps.logistique.models import Prelevement
from .models import AlerteTraitee,RappelLot,NotificationRappel,ParametreSysteme
class RappelSerializer(serializers.ModelSerializer):
    numero_lot=serializers.CharField(source="lot.numero_lot",read_only=True); produit_designation=serializers.CharField(source="lot.produit.designation",read_only=True); declenche_par_nom=serializers.CharField(source="declenche_par.nom",read_only=True); clients=serializers.SerializerMethodField()
    class Meta: model=RappelLot; fields=("id","lot","numero_lot","produit_designation","motif","date_rappel","declenche_par_nom","statut","quantite_retiree","clients"); read_only_fields=fields
    def get_clients(self,o):
        out=[]
        for n in o.notifications.select_related("client","commande"):
            out.append({"id":str(n.id),"client":str(n.client_id),"client_nom":n.client.nom,"telephone":n.client.telephone,"commande":str(n.commande_id),"commande_numero":n.commande.numero,"commande_statut":n.commande.statut,"quantite":n.quantite,"date_sortie":n.date_sortie,"statut":n.statut,"date_notification":n.date_notification})
        return out
class AlerteViewSet(viewsets.ViewSet):
    permission_classes=[IsAuthenticated]
    def list(self,request):
        if request.user.role=="CLIENT": raise PermissionDenied()
        today=timezone.localdate(); param=ParametreSysteme.objects.filter(pk="seuil_peremption_jours").first(); seuil=int(request.query_params.get("seuil_jours",param.valeur if param else 90)); rows=[]
        for lot in Lot.objects.select_related("produit").filter(statut="DISPONIBLE",date_peremption__gte=today,date_peremption__lte=today+timedelta(days=seuil)):
            cle=f"PEREMPTION_PROCHE:{lot.id}"; treated=AlerteTraitee.objects.filter(pk=cle).select_related("traitee_par").first(); days=(lot.date_peremption-today).days; niveau="CRITIQUE" if days<=30 else "ATTENTION"
            rows.append({"cle":cle,"type":"PEREMPTION_PROCHE","niveau":niveau,"statut":"TRAITEE" if treated and treated.niveau==niveau else "ACTIVE","titre":"Péremption proche","detail":f"Lot {lot.numero_lot}, échéance dans {days} jour(s).","produit":str(lot.produit_id),"lot":str(lot.id),"numero_lot":lot.numero_lot,"date_alerte":today,"traitee_par_nom":treated.traitee_par.nom if treated else None,"date_traitement":treated.date_traitement if treated else None})
        for p in Produit.objects.filter(actif=True):
            qty=stock_produit(p)
            if qty<p.seuil_stock_minimal:
                cle=f"STOCK_MINIMAL:{p.id}"; treated=AlerteTraitee.objects.filter(pk=cle).select_related("traitee_par").first(); niveau="CRITIQUE" if qty==0 else "ATTENTION"
                rows.append({"cle":cle,"type":"STOCK_MINIMAL","niveau":niveau,"statut":"TRAITEE" if treated and treated.niveau==niveau else "ACTIVE","titre":"Stock minimal atteint","detail":f"Stock {qty}, seuil {p.seuil_stock_minimal}.","produit":str(p.id),"lot":None,"numero_lot":None,"date_alerte":today,"traitee_par_nom":treated.traitee_par.nom if treated else None,"date_traitement":treated.date_traitement if treated else None})
        st=request.query_params.get("statut"); typ=request.query_params.get("type")
        if st: rows=[r for r in rows if r["statut"]==st]
        if typ: rows=[r for r in rows if r["type"]==typ]
        from rest_framework.pagination import PageNumberPagination
        paginator=PageNumberPagination(); paginator.page_size=20; page=paginator.paginate_queryset(rows,request); return paginator.get_paginated_response(page)
    @action(detail=False,methods=["post"],url_path="traiter")
    def traiter(self,request):
        if request.user.role not in ("ADMINISTRATEUR","PHARMACIEN"): raise PermissionDenied()
        cle=request.data.get("cle")
        if not cle: raise ValidationError({"cle":"Clé obligatoire."})
        today=timezone.localdate(); parts=cle.split(":",1)
        if len(parts)!=2: raise ValidationError({"cle":"Clé d'alerte invalide."})
        if parts[0]=="PEREMPTION_PROCHE":
            lot=Lot.objects.select_related("produit").filter(pk=parts[1]).first()
            if not lot: raise ValidationError({"cle":"Alerte introuvable."})
            days=(lot.date_peremption-today).days; niveau="CRITIQUE" if days<=30 else "ATTENTION"
            obj,_=AlerteTraitee.objects.update_or_create(cle=cle,defaults={"traitee_par":request.user,"niveau":niveau})
            return Response({"cle":cle,"type":"PEREMPTION_PROCHE","niveau":niveau,"statut":"TRAITEE","titre":"Péremption proche","detail":f"Lot {lot.numero_lot}, échéance dans {days} jour(s).","produit":str(lot.produit_id),"lot":str(lot.id),"numero_lot":lot.numero_lot,"date_alerte":today,"traitee_par_nom":request.user.nom,"date_traitement":obj.date_traitement})
        if parts[0]=="STOCK_MINIMAL":
            produit=Produit.objects.filter(pk=parts[1]).first()
            if not produit: raise ValidationError({"cle":"Alerte introuvable."})
            qty=stock_produit(produit); niveau="CRITIQUE" if qty==0 else "ATTENTION"
            obj,_=AlerteTraitee.objects.update_or_create(cle=cle,defaults={"traitee_par":request.user,"niveau":niveau})
            return Response({"cle":cle,"type":"STOCK_MINIMAL","niveau":niveau,"statut":"TRAITEE","titre":"Stock minimal atteint","detail":f"Stock {qty}, seuil {produit.seuil_stock_minimal}.","produit":str(produit.id),"lot":None,"numero_lot":None,"date_alerte":today,"traitee_par_nom":request.user.nom,"date_traitement":obj.date_traitement})
        raise ValidationError({"cle":"Type d'alerte inconnu."})
class RappelViewSet(viewsets.ModelViewSet):
    def get_queryset(self):
        if self.request.user.role=="CLIENT": raise PermissionDenied()
        return super().get_queryset()
    queryset=RappelLot.objects.select_related("lot__produit","declenche_par").prefetch_related("notifications__client","notifications__commande"); serializer_class=RappelSerializer; http_method_names=["get","post","head","options"]
    def create(self,request):
        if request.user.role not in ("ADMINISTRATEUR","PHARMACIEN"): raise PermissionDenied()
        motif=(request.data.get("motif") or "").strip()
        if not motif: raise ValidationError({"motif":"Motif obligatoire."})
        with transaction.atomic():
            try: lot=Lot.objects.select_for_update().get(pk=request.data.get("lot"))
            except (Lot.DoesNotExist,ValueError): raise ValidationError({"lot":"Lot introuvable."})
            if lot.rappels.filter(statut="EN_COURS").exists(): raise ValidationError("Un rappel est déjà en cours pour ce lot.")
            q=max(0,quantite_physique(lot))
            from apps.stock.services import liberer_reservations_lot
            liberer_reservations_lot(lot)
            lot.statut="RETIRE"; lot.save(update_fields=["statut"])
            if q: MouvementStock.objects.create(lot=lot,type="RETRAIT",quantite=q,motif=f"Rappel : {motif}",reference=f"RAPPEL-{lot.id}",utilisateur=request.user)
            rappel=RappelLot.objects.create(lot=lot,motif=motif,declenche_par=request.user,quantite_retiree=q)
            # Regroupe les quantités par client et commande pour éviter les doublons.
            distributions={}
            for prelevement in Prelevement.objects.filter(lot=lot,confirme=True,ligne__commande__statut="LIVREE").select_related("ligne__commande__client"):
                commande=prelevement.ligne.commande; key=(commande.client_id,commande.id)
                if key not in distributions: distributions[key]={"client":commande.client,"commande":commande,"quantite":0,"date_sortie":prelevement.date_prelevement}
                distributions[key]["quantite"]+=prelevement.quantite
                distributions[key]["date_sortie"]=min(distributions[key]["date_sortie"],prelevement.date_prelevement)
            for distribution in distributions.values():
                NotificationRappel.objects.get_or_create(rappel=rappel,client=distribution["client"],commande=distribution["commande"],defaults={"quantite":distribution["quantite"],"date_sortie":distribution["date_sortie"]})
        return Response(RappelSerializer(rappel).data,status=201)
    @action(detail=True,methods=["post"],url_path="cloturer")
    def cloturer(self,request,pk=None):
        if request.user.role not in ("ADMINISTRATEUR","PHARMACIEN"): raise PermissionDenied()
        rappel=self.get_object(); rappel.statut="CLOTURE"; rappel.save(update_fields=["statut"])
        return Response(RappelSerializer(rappel).data)
    @action(detail=True,methods=["post"],url_path=r"clients/(?P<client_id>[^/.]+)/notifier")
    def notifier(self,request,pk=None,client_id=None):
        if request.user.role not in ("ADMINISTRATEUR","PHARMACIEN","RESPONSABLE_COMMERCIAL"): raise PermissionDenied()
        n=NotificationRappel.objects.filter(rappel_id=pk,client_id=client_id).first()
        if not n: raise ValidationError("Client non concerné par ce rappel.")
        n.statut="NOTIFIE"; n.date_notification=timezone.now(); n.save(update_fields=["statut","date_notification"])
        return Response(RappelSerializer(n.rappel).data)
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def fiche_tracabilite(request,lot_id):
    if request.user.role=="CLIENT": raise PermissionDenied()
    lot=Lot.objects.select_related("produit","fournisseur").get(pk=lot_id)
    clients=[]
    for p in Prelevement.objects.filter(lot=lot,confirme=True,ligne__commande__statut="LIVREE").select_related("ligne__commande__client"):
        c=p.ligne.commande; clients.append({"client":str(c.client_id),"client_nom":c.client.nom,"telephone":c.client.telephone,"commande":str(c.id),"commande_numero":c.numero,"commande_statut":c.statut,"quantite":p.quantite,"date_sortie":p.date_prelevement})
    r=RappelLot.objects.filter(lot=lot).first()
    return Response({"lot":LotSerializer(lot).data,"mouvements":MouvementSerializer(lot.mouvements.select_related("utilisateur"),many=True).data,"clients":clients,"rappel":RappelSerializer(r).data if r else None})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def export_tracabilite_csv(request,lot_id):
    if request.user.role=="CLIENT": raise PermissionDenied()
    import csv
    from django.http import HttpResponse
    lot=Lot.objects.select_related("produit","fournisseur").get(pk=lot_id)
    response=HttpResponse(content_type="text/csv; charset=utf-8")
    response["Content-Disposition"]=f'attachment; filename="tracabilite-{lot.numero_lot}.csv"'
    response.write("\ufeff")
    writer=csv.writer(response,delimiter=";")
    writer.writerow(["Lot","Produit","Fournisseur","Péremption","Type","Date","Quantité","Motif","Utilisateur"])
    for m in lot.mouvements.select_related("utilisateur").order_by("date_mouvement"):
        writer.writerow([lot.numero_lot,lot.produit.designation,lot.fournisseur.nom,lot.date_peremption,m.type,m.date_mouvement,m.quantite,m.motif,m.utilisateur.nom])
    return response


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def tracabilite_client(request,client_id):
    if request.user.role=="CLIENT" and str(request.user.client_id)!=str(client_id): raise PermissionDenied()
    from apps.sante.models import Client
    client=Client.objects.filter(pk=client_id).first()
    if not client: raise ValidationError("Client introuvable.")
    debut=request.query_params.get("debut"); fin=request.query_params.get("fin")
    qs=Prelevement.objects.filter(confirme=True,ligne__commande__client=client,ligne__commande__statut="LIVREE").select_related("lot__produit","ligne__commande")
    if debut: qs=qs.filter(date_prelevement__date__gte=debut)
    if fin: qs=qs.filter(date_prelevement__date__lte=fin)
    return Response([{"lot":str(p.lot_id),"numero_lot":p.lot.numero_lot,"produit":p.lot.produit.designation,"commande":str(p.ligne.commande_id),"commande_numero":p.ligne.commande.numero,"quantite":p.quantite,"date_sortie":p.date_prelevement,"date_peremption":p.lot.date_peremption} for p in qs.order_by("-date_prelevement")])
