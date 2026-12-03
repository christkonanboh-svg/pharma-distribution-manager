from django.db import transaction,IntegrityError
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError
from apps.common.permissions import Personnel
from apps.utilisateurs.models import Utilisateur
from .models import Produit,Fournisseur,Client
from .serializers import ProduitSerializer,FournisseurSerializer,ClientSerializer
from .pagination import PaginationReferentiel
class ReferentielViewSet(viewsets.ModelViewSet):
    permission_classes=[Personnel]; pagination_class=PaginationReferentiel
    http_method_names=["get","post","patch","head","options"]
    def get_permissions(self):
        if self.request.method in ("POST","PATCH","PUT","DELETE"):
            allowed=("ADMINISTRATEUR","MAGASINIER","PHARMACIEN")
            if self.basename=="fournisseur": allowed=("ADMINISTRATEUR","MAGASINIER","PHARMACIEN")
            if self.basename=="client": allowed=("ADMINISTRATEUR","RESPONSABLE_COMMERCIAL")
            from rest_framework.permissions import BasePermission
            class WriteRole(BasePermission):
                def has_permission(_,req,view): return bool(req.user and req.user.is_authenticated and req.user.role in allowed)
            return [WriteRole()]
        return super().get_permissions()
    def filter_actif(self,qs):
        a=self.request.query_params.get("actif")
        return qs.filter(actif=(a.lower()=="true")) if a in ("true","false") else qs
class ProduitViewSet(ReferentielViewSet):
    queryset=Produit.objects.all(); serializer_class=ProduitSerializer; search_fields=["code","designation","categorie"]; ordering_fields=["code","designation","categorie","prix_unitaire"]; ordering=["designation"]
    def get_queryset(self):
        qs=self.filter_actif(super().get_queryset()); c=self.request.query_params.get("categorie"); e=self.request.query_params.get("etat")
        if c: qs=qs.filter(categorie__iexact=c)
        if e:
            ids=[p.pk for p in qs if ProduitSerializer(p).data["etat_stock"]==e]
            qs=Produit.objects.filter(pk__in=ids)
        return qs
    @action(detail=False,methods=["get"],url_path="categories")
    def categories(self,request): return Response(sorted(set(Produit.objects.values_list("categorie",flat=True)),key=str.casefold))
class FournisseurViewSet(ReferentielViewSet):
    queryset=Fournisseur.objects.all(); serializer_class=FournisseurSerializer; search_fields=["code","nom","contact","email","telephone"]; ordering_fields=["nom","code"]
    def get_queryset(self): return self.filter_actif(super().get_queryset())
    def perform_create(self,serializer):
        with transaction.atomic():
            n=Fournisseur.objects.select_for_update().count()+1
            serializer.save(code=f"FOU-{n:03d}")
class ClientViewSet(ReferentielViewSet):
    queryset=Client.objects.all(); serializer_class=ClientSerializer; search_fields=["code","nom","contact","email","telephone"]; ordering_fields=["nom","code"]
    def get_queryset(self):
        qs=self.filter_actif(super().get_queryset())
        s=self.request.query_params.get("search"); t=self.request.query_params.get("type")
        if s: qs=qs.filter(Q(nom__icontains=s)|Q(code__icontains=s)|Q(contact__icontains=s)|Q(adresse__icontains=s))
        if t: qs=qs.filter(type__iexact=t)
        return qs
    def perform_create(self,serializer):
        with transaction.atomic(): serializer.save(code=f"CLI-{Client.objects.count()+1:03d}")
