from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import status,viewsets
from rest_framework.decorators import api_view,permission_classes,action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError,PermissionDenied
from apps.common.permissions import RolesAutorises, Personnel
from apps.sante.models import Produit,Fournisseur
from .models import Lot,MouvementStock,Inventaire,LigneInventaire
from .serializers import LotSerializer,MouvementSerializer
from .services import quantite_physique,quantite_disponible_lot
class LotViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes=[Personnel]
    queryset=Lot.objects.select_related("produit","fournisseur").all(); serializer_class=LotSerializer
    search_fields=["numero_lot","produit__code","produit__designation"]; ordering_fields=["date_peremption","date_reception"]
    def get_queryset(self):
        qs=super().get_queryset(); s=self.request.query_params.get("statut"); p=self.request.query_params.get("produit")
        if s=="PERIME": qs=qs.filter(Q(statut="PERIME") | Q(statut="DISPONIBLE",date_peremption__lt=timezone.localdate()))
        elif s: qs=qs.filter(statut=s)
        if p: qs=qs.filter(produit_id=p)
        return qs
    @action(detail=True,methods=["get"],url_path="mouvements")
    def mouvements(self,request,pk=None): return Response(MouvementSerializer(self.get_object().mouvements.select_related("utilisateur"),many=True).data)
    @action(detail=True,methods=["post"],url_path="statut")
    def changer_statut(self,request,pk=None):
        lot=self.get_object(); statut=request.data.get("statut"); motif=(request.data.get("motif") or "").strip()
        if statut not in ("QUARANTAINE","DISPONIBLE","RETIRE") or not motif: raise ValidationError({"detail":"Statut ou motif invalide."})
        if request.user.role not in ("ADMINISTRATEUR","PHARMACIEN","MAGASINIER"): raise PermissionDenied()
        if statut=="DISPONIBLE" and lot.date_peremption<timezone.localdate(): raise ValidationError({"statut":"Un lot périmé ne peut pas redevenir disponible."})
        with transaction.atomic():
            lot=Lot.objects.select_for_update().get(pk=lot.pk)
            if statut in ("RETIRE", "QUARANTAINE"):
                from .services import quantite_physique, liberer_reservations_lot
                q=max(0,quantite_physique(lot)) if statut=="RETIRE" else 0
                liberer_reservations_lot(lot)
                if q: MouvementStock.objects.create(lot=lot,type="RETRAIT",quantite=q,motif=motif,reference=f"RET-{lot.id}",utilisateur=request.user)
            lot.statut=statut; lot.save(update_fields=["statut"])
        return Response(LotSerializer(lot).data)
@api_view(["POST"])
@permission_classes([IsAuthenticated])
def receptionner(request):
    if request.user.role not in ("ADMINISTRATEUR","MAGASINIER","PHARMACIEN"): raise PermissionDenied()
    d=request.data
    required=("produit","fournisseur","numero_lot","date_peremption","quantite_recue")
    for k in required:
        if not d.get(k): raise ValidationError({k:["Ce champ est obligatoire."]})
    try: q=int(d["quantite_recue"])
    except: raise ValidationError({"quantite_recue":["Entier attendu."]})
    if q<=0: raise ValidationError({"quantite_recue":["La quantité doit être positive."]})
    from datetime import date
    try:
        expiration=date.fromisoformat(str(d["date_peremption"]))
        fabrication=date.fromisoformat(str(d["date_fabrication"])) if d.get("date_fabrication") else None
    except ValueError:
        raise ValidationError({"date_peremption":["Date invalide. Format AAAA-MM-JJ attendu."]})
    if fabrication and fabrication>expiration: raise ValidationError({"date_fabrication":["La fabrication ne peut pas être postérieure à la péremption."]})
    if not str(d["numero_lot"]).strip(): raise ValidationError({"numero_lot":["Numéro de lot obligatoire."]})
    produit=Produit.objects.filter(pk=d["produit"],actif=True).first()
    fournisseur=Fournisseur.objects.filter(pk=d["fournisseur"],actif=True).first()
    if not produit: raise ValidationError({"produit":["Produit actif introuvable."]})
    if not fournisseur: raise ValidationError({"fournisseur":["Fournisseur actif introuvable."]})
    with transaction.atomic():
        statut="PERIME" if expiration < timezone.localdate() else ("QUARANTAINE" if d.get("quarantaine") else "DISPONIBLE")
        lot=Lot.objects.create(produit=produit,fournisseur=fournisseur,numero_lot=str(d["numero_lot"]).strip(),date_fabrication=fabrication,date_peremption=expiration,quantite_recue=q,statut=statut,emplacement=d.get("emplacement", ""))
        MouvementStock.objects.create(lot=lot,type="ENTREE",quantite=q,motif="Réception fournisseur",reference=f"REC-{lot.id}",utilisateur=request.user)
    return Response(LotSerializer(lot).data,status=201)
@api_view(["POST"])
@permission_classes([IsAuthenticated])
def inventaire(request):
    if request.user.role not in ("ADMINISTRATEUR","MAGASINIER","PHARMACIEN"): raise PermissionDenied()
    lignes=request.data.get("lignes")
    if not isinstance(lignes,list) or not lignes: raise ValidationError({"lignes":["Au moins une ligne est obligatoire."]})
    with transaction.atomic():
        inv=Inventaire.objects.create(reference=f"INV-{timezone.now():%Y%m%d%H%M%S%f}",cree_par=request.user); ajustements=0
        for item in lignes:
            lot=Lot.objects.select_for_update().get(pk=item["lot"]); counted=int(item["quantite_comptee"]); theoretical=quantite_physique(lot); diff=counted-theoretical
            if counted<0: raise ValidationError({"quantite_comptee":"Valeur négative interdite."})
            motif=(item.get("motif") or "").strip()
            if diff and not motif: raise ValidationError({"motif":"Justification obligatoire pour un écart."})
            LigneInventaire.objects.create(inventaire=inv,lot=lot,quantite_theorique=theoretical,quantite_comptee=counted,motif=motif)
            if diff:
                MouvementStock.objects.create(lot=lot,type="AJUSTEMENT",quantite=diff,motif=motif,reference=inv.reference,utilisateur=request.user); ajustements+=1
    return Response({"reference":inv.reference,"lots_comptes":len(lignes),"ajustements":ajustements})
