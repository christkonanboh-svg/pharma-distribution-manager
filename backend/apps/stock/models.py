import uuid
from django.conf import settings
from django.db import models
from django.core.validators import MinValueValidator
from django.utils import timezone
from apps.sante.models import Produit, Fournisseur

class Lot(models.Model):
    class Statut(models.TextChoices):
        DISPONIBLE="DISPONIBLE","Disponible"; QUARANTAINE="QUARANTAINE","Quarantaine"; PERIME="PERIME","Périmé"; RETIRE="RETIRE","Retiré"
    id=models.UUIDField(primary_key=True,default=uuid.uuid4,editable=False)
    numero_lot=models.CharField(max_length=80)
    produit=models.ForeignKey(Produit,on_delete=models.PROTECT,related_name="lots")
    fournisseur=models.ForeignKey(Fournisseur,on_delete=models.PROTECT,related_name="lots")
    date_fabrication=models.DateField(null=True,blank=True)
    date_peremption=models.DateField(db_index=True)
    quantite_recue=models.PositiveIntegerField(validators=[MinValueValidator(1)])
    statut=models.CharField(max_length=16,choices=Statut.choices,default=Statut.DISPONIBLE,db_index=True)
    emplacement=models.CharField(max_length=100,blank=True)
    date_reception=models.DateTimeField(default=timezone.now)
    class Meta:
        db_table="lots"; ordering=["date_peremption","date_reception"]
        constraints=[models.UniqueConstraint(fields=["numero_lot","produit"],name="uq_lot_numero_produit")]
    def __str__(self): return f"{self.numero_lot} — {self.produit.designation}"

class MouvementStock(models.Model):
    class Type(models.TextChoices):
        ENTREE="ENTREE","Entrée"; SORTIE="SORTIE","Sortie"; AJUSTEMENT="AJUSTEMENT","Ajustement"; RETOUR="RETOUR","Retour"; RETRAIT="RETRAIT","Retrait"
    id=models.UUIDField(primary_key=True,default=uuid.uuid4,editable=False)
    lot=models.ForeignKey(Lot,on_delete=models.PROTECT,related_name="mouvements")
    date_mouvement=models.DateTimeField(default=timezone.now,db_index=True)
    type=models.CharField(max_length=16,choices=Type.choices)
    quantite=models.IntegerField()
    motif=models.CharField(max_length=240)
    reference=models.CharField(max_length=80,blank=True)
    utilisateur=models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.PROTECT,related_name="mouvements_stock")
    class Meta: db_table="mouvements_stock"; ordering=["date_mouvement","id"]
    def delete(self,*a,**kw): raise ValueError("Les mouvements de stock sont inaltérables.")

class Inventaire(models.Model):
    id=models.UUIDField(primary_key=True,default=uuid.uuid4,editable=False)
    reference=models.CharField(max_length=40,unique=True)
    cree_par=models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.PROTECT)
    date_creation=models.DateTimeField(auto_now_add=True)
    class Meta: db_table="inventaires"; ordering=["-date_creation"]

class LigneInventaire(models.Model):
    inventaire=models.ForeignKey(Inventaire,on_delete=models.PROTECT,related_name="lignes")
    lot=models.ForeignKey(Lot,on_delete=models.PROTECT)
    quantite_theorique=models.IntegerField()
    quantite_comptee=models.IntegerField()
    motif=models.CharField(max_length=240)
    class Meta: db_table="lignes_inventaire"; constraints=[models.UniqueConstraint(fields=["inventaire","lot"],name="uq_inventaire_lot")]
