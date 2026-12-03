import uuid

from django.core.validators import MinValueValidator
from django.db import models


class Produit(models.Model):
    """Référentiel des produits pharmaceutiques du catalogue DPCI."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=20, unique=True)
    designation = models.CharField(max_length=120)
    forme = models.CharField(max_length=40)
    dosage = models.CharField(max_length=40, blank=True)
    categorie = models.CharField(max_length=40, db_index=True)
    prix_unitaire = models.PositiveBigIntegerField(validators=[MinValueValidator(0)])
    seuil_stock_minimal = models.PositiveIntegerField(default=0, validators=[MinValueValidator(0)])
    actif = models.BooleanField(default=True, db_index=True)
    date_creation = models.DateTimeField(auto_now_add=True)
    date_modification = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "produits"
        ordering = ["designation", "code"]
        indexes = [models.Index(fields=["categorie", "actif"], name="idx_produit_categorie_actif")]

    def __str__(self):
        return f"{self.code} — {self.designation}"


class Fournisseur(models.Model):
    """Référentiel des fournisseurs, code attribué par le serveur (FOU-001…)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=20, unique=True, editable=False)
    nom = models.CharField(max_length=80, db_index=True)
    contact = models.CharField(max_length=80, blank=True)
    adresse = models.CharField(max_length=160, blank=True)
    telephone = models.CharField(max_length=20)
    email = models.EmailField(max_length=254, blank=True)
    actif = models.BooleanField(default=True, db_index=True)
    produits = models.ManyToManyField("Produit", blank=True, related_name="fournisseurs")
    date_creation = models.DateTimeField(auto_now_add=True)
    date_modification = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "fournisseurs"
        ordering = ["nom", "code"]

    def __str__(self):
        return f"{self.code} — {self.nom}"


class Client(models.Model):
    class Type(models.TextChoices):
        PHARMACIE = "PHARMACIE", "Pharmacie"
        STRUCTURE_SANTE = "STRUCTURE_SANTE", "Structure de santé"
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=20, unique=True, editable=False)
    nom = models.CharField(max_length=120, db_index=True)
    type = models.CharField(max_length=24, choices=Type.choices)
    adresse = models.CharField(max_length=200)
    contact = models.CharField(max_length=100, blank=True)
    telephone = models.CharField(max_length=20)
    email = models.EmailField(blank=True)
    actif = models.BooleanField(default=True, db_index=True)
    date_creation = models.DateTimeField(auto_now_add=True)
    class Meta:
        db_table = "clients"
        ordering = ["nom", "code"]
    def __str__(self): return f"{self.code} — {self.nom}"
