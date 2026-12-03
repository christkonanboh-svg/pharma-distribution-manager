import re
from rest_framework import serializers
from .models import Client,Fournisseur,Produit
from apps.stock.services import stock_produit,etat_stock
TEL=re.compile(r"^\+?[0-9 ()-]{8,24}$")
class ProduitSerializer(serializers.ModelSerializer):
    stock_disponible=serializers.SerializerMethodField(); etat_stock=serializers.SerializerMethodField()
    class Meta:
        model=Produit; fields=("id","code","designation","forme","dosage","categorie","prix_unitaire","seuil_stock_minimal","actif","stock_disponible","etat_stock"); read_only_fields=("id","stock_disponible","etat_stock")
    def validate_code(self,v):
        v=v.strip().upper()
        if not re.fullmatch(r"[A-Z0-9][A-Z0-9-]{1,19}",v): raise serializers.ValidationError("Code invalide.")
        qs=Produit.objects.filter(code=v)
        if self.instance: qs=qs.exclude(pk=self.instance.pk)
        if qs.exists(): raise serializers.ValidationError("Ce code existe déjà.")
        return v
    def get_stock_disponible(self,o): return stock_produit(o)
    def get_etat_stock(self,o): return etat_stock(o)
class FournisseurSerializer(serializers.ModelSerializer):
    produits=serializers.PrimaryKeyRelatedField(queryset=Produit.objects.all(),many=True,required=False)
    class Meta: model=Fournisseur; fields=("id","code","nom","contact","adresse","telephone","email","actif","produits"); read_only_fields=("id","code")
    def validate_telephone(self,v):
        if not TEL.fullmatch(v.strip()): raise serializers.ValidationError("Téléphone invalide.")
        return v.strip()
    def validate_email(self,v): return v.strip().lower()
class ClientSerializer(serializers.ModelSerializer):
    class Meta: model=Client; fields=("id","code","nom","type","adresse","contact","telephone","email","actif"); read_only_fields=("id","code")
    def validate_telephone(self,v):
        if not TEL.fullmatch(v.strip()): raise serializers.ValidationError("Téléphone invalide.")
        return v.strip()
    def validate_email(self,v): return v.strip().lower()
