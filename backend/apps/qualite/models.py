import uuid
from django.conf import settings
from django.db import models
from django.utils import timezone
from apps.sante.models import Client, Produit
from apps.stock.models import Lot
from apps.commandes.models import Commande

class AlerteTraitee(models.Model):
    cle=models.CharField(max_length=120,primary_key=True)
    traitee_par=models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.PROTECT)
    niveau=models.CharField(max_length=12,default="ATTENTION")
    date_traitement=models.DateTimeField(auto_now=True)
    class Meta: db_table="alertes_traitees"

class RappelLot(models.Model):
    class Statut(models.TextChoices): EN_COURS="EN_COURS","En cours"; CLOTURE="CLOTURE","Clôturé"
    id=models.UUIDField(primary_key=True,default=uuid.uuid4,editable=False)
    lot=models.ForeignKey(Lot,on_delete=models.PROTECT,related_name="rappels")
    motif=models.CharField(max_length=300)
    date_rappel=models.DateTimeField(default=timezone.now)
    declenche_par=models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.PROTECT)
    statut=models.CharField(max_length=12,choices=Statut.choices,default=Statut.EN_COURS)
    quantite_retiree=models.PositiveIntegerField(default=0)
    class Meta: db_table="rappels_lots"; ordering=["-date_rappel"]

class NotificationRappel(models.Model):
    class Statut(models.TextChoices): A_CONTACTER="A_CONTACTER","À contacter"; NOTIFIE="NOTIFIE","Notifié"
    id=models.UUIDField(primary_key=True,default=uuid.uuid4,editable=False)
    rappel=models.ForeignKey(RappelLot,on_delete=models.PROTECT,related_name="notifications")
    client=models.ForeignKey(Client,on_delete=models.PROTECT)
    commande=models.ForeignKey(Commande,on_delete=models.PROTECT)
    quantite=models.PositiveIntegerField()
    date_sortie=models.DateTimeField()
    statut=models.CharField(max_length=12,choices=Statut.choices,default=Statut.A_CONTACTER)
    date_notification=models.DateTimeField(null=True,blank=True)
    class Meta: db_table="notifications_rappel"; constraints=[models.UniqueConstraint(fields=["rappel","client","commande"],name="uq_rappel_client_commande")]


class ParametreSysteme(models.Model):
    cle=models.CharField(max_length=60,primary_key=True)
    valeur=models.CharField(max_length=200)
    description=models.CharField(max_length=240,blank=True)
    modifie_le=models.DateTimeField(auto_now=True)
    class Meta: db_table="parametres_systeme"
