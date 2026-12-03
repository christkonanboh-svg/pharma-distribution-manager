from datetime import date,timedelta
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework.authtoken.models import Token
from apps.utilisateurs.models import Utilisateur
from apps.sante.models import Client,Produit,Fournisseur
from apps.stock.models import Lot,MouvementStock
from .models import Commande,LigneCommande

class CycleCommandeTests(TestCase):
    def setUp(self):
        self.admin=Utilisateur.objects.create_user(identifiant="commercial",password="TestPassword!2026",nom="Commercial",email="commercial@example.test",role="RESPONSABLE_COMMERCIAL")
        self.token=Token.objects.create(user=self.admin); self.api=APIClient(); self.api.credentials(HTTP_AUTHORIZATION=f"Token {self.token.key}")
        self.client_fiche=Client.objects.create(code="CLI-001",nom="Pharmacie Test",type="PHARMACIE",adresse="Abidjan",telephone="+2250102030405")
        self.produit=Produit.objects.create(code="MED-001",designation="Produit Test",forme="Comprimé",dosage="10 mg",categorie="Test",prix_unitaire=250,seuil_stock_minimal=2)
        self.fournisseur=Fournisseur.objects.create(code="FOU-001",nom="Fournisseur Test",telephone="+2250102030405")
        self.lot=Lot.objects.create(numero_lot="BATCH-A",produit=self.produit,fournisseur=self.fournisseur,date_peremption=date.today()+timedelta(days=100),quantite_recue=10)
        MouvementStock.objects.create(lot=self.lot,type="ENTREE",quantite=10,motif="Réception",utilisateur=self.admin)
    def test_creation_commande_et_reservation_fefo(self):
        response=self.api.post("/api/commandes",{"client":str(self.client_fiche.id),"remarques":"","lignes":[{"produit":str(self.produit.id),"quantite_demandee":4}]},format="json")
        self.assertEqual(response.status_code,201)
        command_id=response.data["id"]
        validated=self.api.post(f"/api/commandes/{command_id}/valider",{},format="json")
        self.assertEqual(validated.status_code,200)
        self.assertEqual(validated.data["statut"],"VALIDEE")
        self.assertEqual(validated.data["lignes"][0]["quantite_reservee"],4)
