import uuid
from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.db import models

class GestionnaireUtilisateur(BaseUserManager):
    use_in_migrations = True
    def create_user(self, identifiant, password=None, **extra_fields):
        if not identifiant:
            raise ValueError("L'identifiant est obligatoire.")
        user = self.model(identifiant=identifiant.strip(), **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user
    def create_superuser(self, identifiant, password=None, **extra_fields):
        extra_fields.setdefault("role", Utilisateur.Role.ADMINISTRATEUR)
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("statut", Utilisateur.Statut.ACTIF)
        return self.create_user(identifiant, password, **extra_fields)

class Utilisateur(AbstractBaseUser, PermissionsMixin):
    class Role(models.TextChoices):
        ADMINISTRATEUR = "ADMINISTRATEUR", "Administrateur"
        RESPONSABLE_COMMERCIAL = "RESPONSABLE_COMMERCIAL", "Responsable commercial"
        MAGASINIER = "MAGASINIER", "Magasinier"
        LIVREUR = "LIVREUR", "Livreur"
        PHARMACIEN = "PHARMACIEN", "Pharmacien responsable"
        CLIENT = "CLIENT", "Client"
    class Statut(models.TextChoices):
        ACTIF = "ACTIF", "Actif"
        INACTIF = "INACTIF", "Inactif"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    identifiant = models.CharField(max_length=80, unique=True)
    nom = models.CharField(max_length=160)
    email = models.EmailField(unique=True)
    role = models.CharField(max_length=32, choices=Role.choices)
    fonction = models.CharField(max_length=120, blank=True)
    statut = models.CharField(max_length=10, choices=Statut.choices, default=Statut.ACTIF)
    client_id = models.UUIDField(null=True, blank=True, help_text="Fiche client liée pour le rôle CLIENT; relation formalisée dans le module clients.")
    date_creation = models.DateTimeField(auto_now_add=True)
    is_staff = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    objects = GestionnaireUtilisateur()
    USERNAME_FIELD = "identifiant"
    REQUIRED_FIELDS = ["nom", "email", "role"]

    class Meta:
        db_table = "utilisateurs"
        ordering = ["nom", "identifiant"]

    def save(self, *args, **kwargs):
        self.is_active = self.statut == self.Statut.ACTIF
        super().save(*args, **kwargs)

    @property
    def derniere_connexion(self):
        return self.last_login

    def __str__(self):
        return f"{self.identifiant} ({self.get_role_display()})"
