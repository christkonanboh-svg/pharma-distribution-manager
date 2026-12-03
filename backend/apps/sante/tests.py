from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from apps.commandes.models import Commande, LigneCommande
from apps.utilisateurs.models import Utilisateur
from .models import Client, Fournisseur, Produit


class ReferentielsApiTests(APITestCase):
    def setUp(self):
        self.admin = Utilisateur.objects.create_user(
            identifiant="admin-test", password="TestPassword!2026", nom="Admin Test",
            email="admin-test@example.test", role=Utilisateur.Role.ADMINISTRATEUR,
        )
        self.token = Token.objects.create(user=self.admin)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.token.key}")

    def test_creation_produit_et_champs_calcules(self):
        response = self.client.post("/api/produits", {
            "code": "par-1000", "designation": "Paracétamol 500 mg",
            "forme": "Comprimé", "dosage": "500 mg", "categorie": "Antalgique",
            "prix_unitaire": 1500, "seuil_stock_minimal": 10,
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["code"], "PAR-1000")
        self.assertEqual(response.data["stock_disponible"], 0)
        self.assertEqual(response.data["etat_stock"], "RUPTURE")
        self.assertEqual(Produit.objects.count(), 1)

    def test_code_produit_duplique_refuse(self):
        Produit.objects.create(code="PAR-1000", designation="Paracétamol", forme="Comprimé", categorie="Antalgique", prix_unitaire=100, seuil_stock_minimal=0)
        response = self.client.post("/api/produits", {
            "code": "PAR-1000", "designation": "Autre", "forme": "Comprimé",
            "dosage": "", "categorie": "Antalgique", "prix_unitaire": 100,
            "seuil_stock_minimal": 0,
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("code", response.data)

    def test_categories_retourne_chaine_unique(self):
        Produit.objects.create(code="PAR-1000", designation="Paracétamol", forme="Comprimé", categorie="Antalgique", prix_unitaire=100, seuil_stock_minimal=0)
        Produit.objects.create(code="IBU-2000", designation="Ibuprofène", forme="Comprimé", categorie="Antalgique", prix_unitaire=200, seuil_stock_minimal=0)
        Produit.objects.create(code="AMO-3000", designation="Amoxicilline", forme="Gélule", categorie="Antibiotique", prix_unitaire=500, seuil_stock_minimal=0)
        response = self.client.get("/api/produits/categories")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, ["Antalgique", "Antibiotique"])

    def test_creation_fournisseur_attribue_code(self):
        response = self.client.post("/api/fournisseurs", {
            "nom": "Grossiste Santé CI", "contact": "Service commercial",
            "telephone": "+225 27 21 75 00 00", "email": "CONTACT@EXAMPLE.CI",
            "adresse": "Abidjan, Côte d'Ivoire",
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["code"], "FOU-001")
        self.assertEqual(response.data["email"], "contact@example.ci")
        self.assertEqual(Fournisseur.objects.count(), 1)

    def test_livreur_ne_peut_pas_modifier_referentiels(self):
        livreur = Utilisateur.objects.create_user(
            identifiant="livreur-test", password="TestPassword!2026", nom="Livreur Test",
            email="livreur-test@example.test", role=Utilisateur.Role.LIVREUR,
        )
        token = Token.objects.create(user=livreur)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        response = self.client.post("/api/produits", {
            "code": "PAR-1000", "designation": "Paracétamol", "forme": "Comprimé",
            "dosage": "500 mg", "categorie": "Antalgique", "prix_unitaire": 100,
            "seuil_stock_minimal": 0,
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_client_ne_peut_pas_consulter_referentiels_internes(self):
        client_user = Utilisateur.objects.create_user(
            identifiant="client-test", password="TestPassword!2026", nom="Client Test",
            email="client-test@example.test", role=Utilisateur.Role.CLIENT,
        )
        token = Token.objects.create(user=client_user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        response = self.client.get("/api/produits")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class PortailClientApiTests(APITestCase):
    """Le portail client liste les commandes de la fiche liée au compte."""

    def setUp(self):
        self.fiche = Client.objects.create(
            code="CLI-0001", nom="Pharmacie Test", type=Client.Type.PHARMACIE,
            adresse="Abidjan", telephone="+225 07 00 00 00 00", email="client@example.test",
        )
        self.utilisateur = Utilisateur.objects.create_user(
            identifiant="client.portail", password="TestPassword!2026", nom="Client Portail",
            email="client.portail@example.test", role=Utilisateur.Role.CLIENT,
            client_id=self.fiche.id,
        )
        token = Token.objects.create(user=self.utilisateur)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        self.produit = Produit.objects.create(
            code="PAR-1000", designation="Paracétamol 500 mg", forme="Comprimé",
            categorie="Antalgique", prix_unitaire=1500, seuil_stock_minimal=10,
        )
        self.commande = Commande.objects.create(
            numero="CMD-TEST-0001", client=self.fiche, cree_par=self.utilisateur,
            statut=Commande.Statut.BROUILLON, montant_total=1500,
        )
        LigneCommande.objects.create(
            commande=self.commande, produit=self.produit, quantite_demandee=1,
            prix_unitaire=1500,
        )

    def test_liste_des_commandes_du_client(self):
        response = self.client.get("/api/client/commandes")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["numero"], "CMD-TEST-0001")

    def test_detail_dune_commande_du_client(self):
        response = self.client.get(f"/api/client/commandes/{self.commande.id}")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["commande"]["numero"], "CMD-TEST-0001")
        self.assertIsNone(response.data["livraison"])
