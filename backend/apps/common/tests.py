from django.test import SimpleTestCase


class AccueilApiTests(SimpleTestCase):
    """La racine du serveur expose un annuaire minimal, pas une page 404."""

    def test_racine_indique_ou_se_trouve_l_api(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["service"], "dpci-api")
        self.assertEqual(response.json()["api"], "/api/")
        self.assertEqual(response.json()["sante"], "/api/health/")
