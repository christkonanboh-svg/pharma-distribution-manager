import uuid
from django.conf import settings
from django.db import models
from django.utils import timezone
from apps.commandes.models import Commande, LigneCommande
from apps.stock.models import Lot

class Prelevement(models.Model):
    id=models.UUIDField(primary_key=True,default=uuid.uuid4,editable=False)
    ligne=models.ForeignKey(LigneCommande,on_delete=models.PROTECT,related_name="prelevements")
    lot=models.ForeignKey(Lot,on_delete=models.PROTECT)
    quantite=models.PositiveIntegerField()
    date_prelevement=models.DateTimeField(default=timezone.now)
    confirme=models.BooleanField(default=False)
    class Meta: db_table="prelevements"

class Livraison(models.Model):
    class Statut(models.TextChoices):
        EN_ATTENTE="EN_ATTENTE","En attente"; EN_COURS="EN_COURS","En cours"; LIVREE="LIVREE","Livrée"; RETOURNEE="RETOURNEE","Retournée"
    id=models.UUIDField(primary_key=True,default=uuid.uuid4,editable=False)
    commande=models.ForeignKey(Commande,on_delete=models.PROTECT,related_name="livraisons")
    livreur=models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.PROTECT,related_name="livraisons_assignees")
    statut=models.CharField(max_length=16,choices=Statut.choices,default=Statut.EN_ATTENTE,db_index=True)
    date_depart=models.DateTimeField(default=timezone.now)
    date_livraison=models.DateTimeField(null=True,blank=True)
    remarques=models.TextField(blank=True)
    class Meta: db_table="livraisons"; ordering=["-date_depart"]

class RetourLivraison(models.Model):
    id=models.UUIDField(primary_key=True,default=uuid.uuid4,editable=False)
    livraison=models.ForeignKey(Livraison,on_delete=models.PROTECT,related_name="retours")
    lot=models.ForeignKey(Lot,on_delete=models.PROTECT)
    quantite=models.PositiveIntegerField()
    motif=models.CharField(max_length=240)
    decision=models.CharField(max_length=20,default="QUARANTAINE",choices=[("QUARANTAINE","En quarantaine"),("REMISE_EN_STOCK","Remise en stock"),("RETRAIT","Retrait")])
    remise_en_stock=models.BooleanField(default=False)
    date_retour=models.DateTimeField(auto_now_add=True)
    class Meta: db_table="retours_livraison"

class LivraisonPrelevement(models.Model):
    livraison=models.ForeignKey(Livraison,on_delete=models.PROTECT,related_name="lignes_livraison")
    prelevement=models.ForeignKey(Prelevement,on_delete=models.PROTECT)
    quantite=models.PositiveIntegerField()
    class Meta: db_table="livraisons_prelevements"; constraints=[models.UniqueConstraint(fields=["livraison","prelevement"],name="uq_livraison_prelevement")]


class Tournee(models.Model):
    class Statut(models.TextChoices): PLANIFIEE="PLANIFIEE","Planifiée"; EN_COURS="EN_COURS","En cours"; TERMINEE="TERMINEE","Terminée"
    id=models.UUIDField(primary_key=True,default=uuid.uuid4,editable=False)
    code=models.CharField(max_length=32,unique=True)
    date_tournee=models.DateField()
    zone=models.CharField(max_length=120)
    livreur=models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.PROTECT,related_name="tournees")
    statut=models.CharField(max_length=12,choices=Statut.choices,default="PLANIFIEE")
    livraisons=models.ManyToManyField(Livraison,through="LigneTournee",related_name="tournees")
    date_creation=models.DateTimeField(auto_now_add=True)
    class Meta: db_table="tournees"; ordering=["date_tournee","zone"]

class LigneTournee(models.Model):
    tournee=models.ForeignKey(Tournee,on_delete=models.PROTECT)
    livraison=models.ForeignKey(Livraison,on_delete=models.PROTECT)
    ordre=models.PositiveIntegerField(default=1)
    class Meta: db_table="lignes_tournee"; constraints=[models.UniqueConstraint(fields=["tournee","livraison"],name="uq_tournee_livraison")]; ordering=["ordre"]
