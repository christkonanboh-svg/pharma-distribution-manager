# Generated for DPCI phase 2: product and supplier referentials.
import uuid
from django.core.validators import MinValueValidator
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True
    dependencies = []

    operations = [
        migrations.CreateModel(
            name="Fournisseur",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("code", models.CharField(editable=False, max_length=20, unique=True)),
                ("nom", models.CharField(db_index=True, max_length=80)),
                ("contact", models.CharField(blank=True, max_length=80)),
                ("adresse", models.CharField(blank=True, max_length=160)),
                ("telephone", models.CharField(max_length=20)),
                ("email", models.EmailField(blank=True, max_length=254)),
                ("actif", models.BooleanField(db_index=True, default=True)),
                ("date_creation", models.DateTimeField(auto_now_add=True)),
                ("date_modification", models.DateTimeField(auto_now=True)),
            ],
            options={"db_table": "fournisseurs", "ordering": ["nom", "code"]},
        ),
        migrations.CreateModel(
            name="Produit",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("code", models.CharField(max_length=20, unique=True)),
                ("designation", models.CharField(max_length=120)),
                ("forme", models.CharField(max_length=40)),
                ("dosage", models.CharField(blank=True, max_length=40)),
                ("categorie", models.CharField(db_index=True, max_length=40)),
                ("prix_unitaire", models.PositiveBigIntegerField(validators=[MinValueValidator(0)])),
                ("seuil_stock_minimal", models.PositiveIntegerField(default=0, validators=[MinValueValidator(0)])),
                ("actif", models.BooleanField(db_index=True, default=True)),
                ("date_creation", models.DateTimeField(auto_now_add=True)),
                ("date_modification", models.DateTimeField(auto_now=True)),
            ],
            options={"db_table": "produits", "ordering": ["designation", "code"]},
        ),
        migrations.AddIndex(
            model_name="produit",
            index=models.Index(fields=["categorie", "actif"], name="idx_produit_categorie_actif"),
        ),
    ]
