from rest_framework import serializers
from .models import Livraison
class LivraisonSerializer(serializers.ModelSerializer):
    commande_numero=serializers.CharField(source="commande.numero",read_only=True); client_nom=serializers.CharField(source="commande.client.nom",read_only=True); adresse=serializers.CharField(source="commande.client.adresse",read_only=True); livreur_nom=serializers.CharField(source="livreur.nom",read_only=True)
    class Meta: model=Livraison; fields=("id","commande","commande_numero","client_nom","adresse","statut","livreur","livreur_nom","date_depart","date_livraison","remarques"); read_only_fields=fields


from .models import Tournee,LigneTournee
class TourneeSerializer(serializers.ModelSerializer):
    livraisons=serializers.PrimaryKeyRelatedField(queryset=Livraison.objects.all(),many=True,write_only=True,required=False)
    livraisons_detail=serializers.SerializerMethodField()
    livreur_nom=serializers.CharField(source="livreur.nom",read_only=True)
    class Meta: model=Tournee; fields=("id","code","date_tournee","zone","livreur","livreur_nom","statut","livraisons","livraisons_detail"); read_only_fields=("id","code","statut","livraisons_detail")
    def get_livraisons_detail(self,obj): return LivraisonSerializer(obj.livraisons.select_related("commande__client","livreur"),many=True).data
    def validate_livreur(self,value):
        if value.role!="LIVREUR" or value.statut!="ACTIF": raise serializers.ValidationError("Choisissez un livreur actif.")
        return value
    def validate_livraisons(self,value):
        if any(item.statut!="EN_COURS" for item in value): raise serializers.ValidationError("Seules les livraisons en cours peuvent être regroupées.")
        return value
    def create(self,validated_data):
        from django.utils import timezone
        livraisons=validated_data.pop("livraisons",[])
        obj=Tournee.objects.create(code=f"TRN-{timezone.now():%Y%m%d%H%M%S%f}",**validated_data)
        for index,livraison in enumerate(livraisons,1): LigneTournee.objects.create(tournee=obj,livraison=livraison,ordre=index)
        return obj
    def update(self,instance,validated_data):
        livraisons=validated_data.pop("livraisons",None)
        for key,value in validated_data.items(): setattr(instance,key,value)
        instance.save()
        if livraisons is not None:
            LigneTournee.objects.filter(tournee=instance).delete()
            for index,livraison in enumerate(livraisons,1): LigneTournee.objects.create(tournee=instance,livraison=livraison,ordre=index)
        return instance
