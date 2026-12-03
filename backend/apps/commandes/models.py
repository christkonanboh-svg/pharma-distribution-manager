import uuid
from django.conf import settings
from django.db import models
from django.core.validators import MinValueValidator
from django.utils import timezone
from apps.sante.models import Client, Produit

class Commande(models.Model):
    class Statut(models.TextChoices):
        BROUILLON="BROUILLON","Brouillon"; VALIDEE="VALIDEE","Validée"; EN_PREPARATION="EN_PREPARATION","En préparation"; PRETE="PRETE","Prête"; EXPEDIEE="EXPEDIEE","Expédiée"; LIVREE="LIVREE","Livrée"; ANNULEE="ANNULEE","Annulée"
    id=models.UUIDField(primary_key=True,default=uuid.uuid4,editable=False)
    numero=models.CharField(max_length=30,unique=True)
    client=models.ForeignKey(Client,on_delete=models.PROTECT,related_name="commandes")
    date_commande=models.DateTimeField(default=timezone.now,db_index=True)
    statut=models.CharField(max_length=20,choices=Statut.choices,default=Statut.BROUILLON,db_index=True)
    montant_total=models.PositiveBigIntegerField(default=0)
    remarques=models.TextField(blank=True)
    cree_par=models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.PROTECT,related_name="commandes_creees")
    date_validation=models.DateTimeField(null=True,blank=True)
    preparateur=models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.PROTECT,null=True,blank=True,related_name="commandes_preparees")
    class Meta: db_table="commandes"; ordering=["-date_commande"]
    def liberer_reservations(self):
        for ligne in self.lignes.all():
            ligne.reservations.filter(active=True).update(active=False)
            if ligne.quantite_reservee:
                ligne.quantite_reservee = 0
                ligne.save(update_fields=["quantite_reservee"])
        self.statut = self.Statut.ANNULEE
        self.save(update_fields=["statut"])

class LigneCommande(models.Model):
    id=models.UUIDField(primary_key=True,default=uuid.uuid4,editable=False)
    commande=models.ForeignKey(Commande,on_delete=models.PROTECT,related_name="lignes")
    produit=models.ForeignKey(Produit,on_delete=models.PROTECT)
    quantite_demandee=models.PositiveIntegerField(validators=[MinValueValidator(1)])
    quantite_reservee=models.PositiveIntegerField(default=0)
    quantite_servie=models.PositiveIntegerField(default=0)
    prix_unitaire=models.PositiveBigIntegerField()
    class Meta: db_table="lignes_commande"

class ReservationStock(models.Model):
    id=models.UUIDField(primary_key=True,default=uuid.uuid4,editable=False)
    ligne=models.ForeignKey(LigneCommande,on_delete=models.PROTECT,related_name="reservations")
    lot=models.ForeignKey("stock.Lot",on_delete=models.PROTECT)
    quantite=models.PositiveIntegerField()
    active=models.BooleanField(default=True)
    date_creation=models.DateTimeField(auto_now_add=True)
    class Meta: db_table="reservations_stock"
