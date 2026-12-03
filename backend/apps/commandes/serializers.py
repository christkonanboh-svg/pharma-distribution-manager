from rest_framework import serializers
from django.utils import timezone
from .models import Commande,LigneCommande
class LigneCommandeSerializer(serializers.ModelSerializer):
    produit_code=serializers.CharField(source="produit.code",read_only=True); produit_designation=serializers.CharField(source="produit.designation",read_only=True)
    class Meta: model=LigneCommande; fields=("id","produit","produit_code","produit_designation","quantite_demandee","quantite_reservee","quantite_servie","prix_unitaire"); read_only_fields=("id","quantite_reservee","quantite_servie","prix_unitaire","produit_code","produit_designation")
class CommandeSerializer(serializers.ModelSerializer):
    lignes=LigneCommandeSerializer(many=True); client_nom=serializers.CharField(source="client.nom",read_only=True); cree_par_nom=serializers.CharField(source="cree_par.nom",read_only=True); preparateur_nom=serializers.CharField(source="preparateur.nom",read_only=True,allow_null=True)
    class Meta: model=Commande; fields=("id","numero","client","client_nom","date_commande","statut","montant_total","remarques","lignes","cree_par","cree_par_nom","date_validation","preparateur_nom"); read_only_fields=("id","numero","date_commande","statut","montant_total","cree_par","cree_par_nom","date_validation","preparateur_nom")
    def validate(self,attrs):
        client=attrs.get("client",getattr(self.instance,"client",None))
        if client and not client.actif: raise serializers.ValidationError({"client":"Client inactif ou indisponible."})
        lignes=attrs.get("lignes",[])
        seen=set()
        for ligne in lignes:
            produit=ligne["produit"]
            if not produit.actif: raise serializers.ValidationError({"lignes":"Un produit est inactif ou retiré du catalogue."})
            if produit.pk in seen: raise serializers.ValidationError({"lignes":"Un produit ne peut apparaître qu'une seule fois par commande."})
            seen.add(produit.pk)
            if ligne["quantite_demandee"]<1: raise serializers.ValidationError({"lignes":"La quantité demandée doit être supérieure à zéro."})
        return attrs
    def create(self,validated_data):
        lignes=validated_data.pop("lignes"); req=self.context["request"]
        if not lignes: raise serializers.ValidationError({"lignes":"Au moins une ligne est obligatoire."})
        c=Commande.objects.create(numero=f"CMD-{timezone.now():%Y%m%d%H%M%S%f}",cree_par=req.user,**validated_data)
        total=0
        for l in lignes:
            from apps.sante.models import Produit
            p=l["produit"]; price=p.prix_unitaire; LigneCommande.objects.create(commande=c,produit=p,quantite_demandee=l["quantite_demandee"],prix_unitaire=price); total+=price*l["quantite_demandee"]
        c.montant_total=total; c.save(update_fields=["montant_total"]); return c
    def update(self,instance,validated_data):
        if instance.statut!="BROUILLON": raise serializers.ValidationError("Seule une commande brouillon peut être modifiée.")
        lignes=validated_data.pop("lignes",None)
        for k,v in validated_data.items(): setattr(instance,k,v)
        instance.save()
        if lignes is not None:
            instance.lignes.all().delete(); total=0
            for l in lignes:
                p=l["produit"]; price=p.prix_unitaire; LigneCommande.objects.create(commande=instance,produit=p,quantite_demandee=l["quantite_demandee"],prix_unitaire=price); total+=price*l["quantite_demandee"]
            instance.montant_total=total; instance.save(update_fields=["montant_total"])
        return instance
