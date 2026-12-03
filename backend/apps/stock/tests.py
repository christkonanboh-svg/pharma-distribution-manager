from datetime import date, timedelta
from django.test import TestCase
from apps.utilisateurs.models import Utilisateur
from apps.sante.models import Produit, Fournisseur
from .models import Lot, MouvementStock
from .services import quantite_disponible_lot, prelever_fefo

class ReglesStockTests(TestCase):
    def setUp(self):
        self.user = Utilisateur.objects.create_user(
            identifiant="magasinier-test", password="TestPassword!2026",
            nom="Magasinier Test", email="magasinier@example.test", role="MAGASINIER"
        )
        self.produit = Produit.objects.create(code="PAR-500", designation="Paracetamol", forme="Comprimé", dosage="500 mg", categorie="Antalgique", prix_unitaire=100, seuil_stock_minimal=5)
        self.fournisseur = Fournisseur.objects.create(code="FOU-001", nom="Fournisseur Test", telephone="+2250102030405")
    def lot(self, numero, expiry, qty, statut="DISPONIBLE"):
        lot=Lot.objects.create(numero_lot=numero,produit=self.produit,fournisseur=self.fournisseur,date_peremption=expiry,quantite_recue=qty,statut=statut)
        MouvementStock.objects.create(lot=lot,type="ENTREE",quantite=qty,motif="Réception test",utilisateur=self.user)
        return lot
    def test_fefo_selectionne_date_la_plus_proche(self):
        soon=self.lot("LOT-A",date.today()+timedelta(days=30),5)
        self.lot("LOT-B",date.today()+timedelta(days=90),8)
        allocations,rest=prelever_fefo(self.produit,7)
        self.assertEqual(allocations[0][0].id,soon.id)
        self.assertEqual(allocations[0][1],5)
        self.assertEqual(rest,0)
    def test_lot_perime_non_disponible(self):
        lot=self.lot("LOT-OLD",date.today()-timedelta(days=1),10)
        self.assertEqual(quantite_disponible_lot(lot),0)
        allocations,rest=prelever_fefo(self.produit,3)
        self.assertEqual(allocations,[])
        self.assertEqual(rest,3)
    def test_quarantaine_exclue_du_stock(self):
        lot=self.lot("LOT-Q",date.today()+timedelta(days=60),10,"QUARANTAINE")
        self.assertEqual(quantite_disponible_lot(lot),0)
    def test_mouvement_ne_peut_pas_etre_supprime_individuellement(self):
        lot=self.lot("LOT-LOCK",date.today()+timedelta(days=60),10)
        movement=lot.mouvements.first()
        with self.assertRaises(ValueError): movement.delete()
