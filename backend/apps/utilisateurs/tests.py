from django.urls import reverse
from rest_framework.test import APITestCase
from rest_framework.authtoken.models import Token
from .models import Utilisateur

class AuthentificationTests(APITestCase):
    def setUp(self):
        self.user = Utilisateur.objects.create_user(
            identifiant="admin.dpci", password="MotDePasse-Solide-2026!",
            nom="Administrateur DPCI", email="admin@example.test", role=Utilisateur.Role.ADMINISTRATEUR,
        )
    def test_connexion_retourne_token_et_utilisateur(self):
        response = self.client.post("/api/auth/connexion", {
            "identifiant": "admin.dpci", "mot_de_passe": "MotDePasse-Solide-2026!"
        }, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertIn("token", response.data)
        self.assertEqual(response.data["utilisateur"]["identifiant"], "admin.dpci")
    def test_moi_refuse_sans_token(self):
        response = self.client.get("/api/auth/moi")
        self.assertEqual(response.status_code, 401)
    def test_moi_retourne_utilisateur_avec_token(self):
        token = Token.objects.create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        response = self.client.get("/api/auth/moi")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["role"], "ADMINISTRATEUR")
