# Initial migration for the custom DPCI user model.
import uuid
import apps.utilisateurs.models
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True
    dependencies = [
        ("auth", "0012_alter_user_first_name_max_length"),
    ]
    operations = [
        migrations.CreateModel(
            name="Utilisateur",
            fields=[
                ("password", models.CharField(max_length=128, verbose_name="password")),
                ("last_login", models.DateTimeField(blank=True, null=True, verbose_name="last login")),
                ("is_superuser", models.BooleanField(default=False, help_text="Designates that this user has all permissions without explicitly assigning them.", verbose_name="superuser status")),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("identifiant", models.CharField(max_length=80, unique=True)),
                ("nom", models.CharField(max_length=160)),
                ("email", models.EmailField(max_length=254, unique=True)),
                ("role", models.CharField(choices=[("ADMINISTRATEUR", "Administrateur"), ("RESPONSABLE_COMMERCIAL", "Responsable commercial"), ("MAGASINIER", "Magasinier"), ("LIVREUR", "Livreur"), ("PHARMACIEN", "Pharmacien responsable"), ("CLIENT", "Client")], max_length=32)),
                ("fonction", models.CharField(blank=True, max_length=120)),
                ("statut", models.CharField(choices=[("ACTIF", "Actif"), ("INACTIF", "Inactif")], default="ACTIF", max_length=10)),
                ("client_id", models.UUIDField(blank=True, help_text="Fiche client liée pour le rôle CLIENT; relation formalisée dans le module clients.", null=True)),
                ("date_creation", models.DateTimeField(auto_now_add=True)),
                ("is_staff", models.BooleanField(default=False)),
                ("is_active", models.BooleanField(default=True)),
                ("groups", models.ManyToManyField(blank=True, help_text="The groups this user belongs to. A user will get all permissions granted to each of their groups.", related_name="user_set", related_query_name="user", to="auth.group", verbose_name="groups")),
                ("user_permissions", models.ManyToManyField(blank=True, help_text="Specific permissions for this user.", related_name="user_set", related_query_name="user", to="auth.permission", verbose_name="user permissions")),
            ],
            options={"db_table": "utilisateurs", "ordering": ["nom", "identifiant"]},
            managers=[("objects", apps.utilisateurs.models.GestionnaireUtilisateur())],
        ),
    ]
