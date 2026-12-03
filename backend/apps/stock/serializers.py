from rest_framework import serializers
from .models import Lot,MouvementStock
from .services import quantite_physique
class LotSerializer(serializers.ModelSerializer):
    produit_code=serializers.CharField(source="produit.code",read_only=True); produit_designation=serializers.CharField(source="produit.designation",read_only=True); fournisseur_nom=serializers.CharField(source="fournisseur.nom",read_only=True)
    quantite_disponible=serializers.SerializerMethodField()
    class Meta: model=Lot; fields=("id","numero_lot","produit","fournisseur","produit_code","produit_designation","fournisseur_nom","date_fabrication","date_peremption","quantite_recue","quantite_disponible","statut","emplacement","date_reception"); read_only_fields=("id","quantite_disponible","date_reception")
    def get_quantite_disponible(self,o):
        from .services import quantite_physique
        return max(0,quantite_physique(o))
    def to_representation(self,instance):
        d=super().to_representation(instance)
        from django.utils import timezone
        if d["statut"]=="DISPONIBLE" and instance.date_peremption<timezone.localdate(): d["statut"]="PERIME"
        return d
class MouvementSerializer(serializers.ModelSerializer):
    utilisateur_nom=serializers.CharField(source="utilisateur.nom",read_only=True)
    class Meta: model=MouvementStock; fields=("id","lot","date_mouvement","type","quantite","motif","reference","utilisateur","utilisateur_nom"); read_only_fields=fields
