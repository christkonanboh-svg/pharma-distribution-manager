"""Jeu de données de démonstration, aligné sur les mocks du frontend.

La commande est idempotente : elle peut être rejouée sans dupliquer les
référentiels, les lots, les mouvements initiaux ni les commandes déjà créées.
"""

from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.commandes.models import Commande, LigneCommande, ReservationStock
from apps.logistique.models import (
    LigneTournee,
    Livraison,
    LivraisonPrelevement,
    Prelevement,
    Tournee,
)
from apps.qualite.models import RappelLot
from apps.sante.models import Client, Fournisseur, Produit
from apps.stock.models import Lot, MouvementStock
from apps.stock.services import prelever_fefo
from apps.utilisateurs.models import Utilisateur

MOT_DE_PASSE = "demo1234"

COMPTES = (
    ("admin", "Administrateur DPCI", "admin@dpci.ci", "ADMINISTRATEUR", "Administrateur système", True),
    ("a.konan", "Amadou Konan", "a.konan@dpci.ci", "RESPONSABLE_COMMERCIAL", "Responsable commercial", False),
    ("p.koffi", "Dr Patrick Koffi", "p.koffi@dpci.ci", "PHARMACIEN", "Pharmacien responsable", False),
    ("m.diabate", "Moussa Diabaté", "m.diabate@dpci.ci", "MAGASINIER", "Responsable magasin", False),
    ("a.yao", "Aya Yao", "a.yao@dpci.ci", "MAGASINIER", "Préparatrice", False),
    ("s.traore", "Salif Traoré", "s.traore@dpci.ci", "LIVREUR", "Livreur", False),
    ("pharmacie.plateau", "Pharmacie du Plateau", "contact@pharmacie-plateau.ci", "CLIENT", "", False),
    ("chu.treichville", "CHU de Treichville", "pharmacie@chu-treichville.ci", "CLIENT", "", False),
)

FOURNISSEURS = (
    ("FOU-001", "Laborex CI", "Mariam Ouattara", "+225 27 21 75 00 00", "commandes@laborex.ci", "Zone 4, Marcory, Abidjan"),
    ("FOU-002", "COPHARMA", "Jean-Marc Kouadio", "+225 27 22 40 18 20", "ventes@copharma.ci", "Boulevard VGE, Treichville, Abidjan"),
    ("FOU-003", "Ubipharm", "Fatou Diallo", "+225 27 20 31 44 08", "ci@ubipharm.com", "Rue du Commerce, Plateau, Abidjan"),
    ("FOU-004", "TEDIS Pharma", "Serge N'Guessan", "+225 27 23 45 90 12", "abidjan@tedispharma.com", "Zone industrielle, Yopougon, Abidjan"),
)

PRODUITS = (
    ("PAR-1000", "Doliprane 1000 mg", "Comprimé", "1000 mg", "Antalgique", 1850, 100),
    ("AMO-500", "Amoxicilline 500 mg", "Gélule", "500 mg", "Antibiotique", 3200, 50),
    ("OME-020", "Oméprazole 20 mg", "Gélule", "20 mg", "Gastro-entérologie", 2750, 80),
    ("ART-020", "Artéméther/Luméfantrine", "Comprimé", "20/120 mg", "Antipaludique", 4900, 60),
    ("PAR-500", "Paracétamol 500 mg", "Comprimé", "500 mg", "Antalgique", 950, 150),
    ("IBU-400", "Ibuprofène 400 mg", "Comprimé", "400 mg", "Anti-inflammatoire", 1500, 90),
    ("CIP-500", "Ciprofloxacine 500 mg", "Comprimé", "500 mg", "Antibiotique", 2400, 40),
    ("SER-09", "Sérum physiologique 0,9 %", "Ampoule", "10 ml", "Solution", 450, 200),
)

CLIENTS = (
    ("CLI-0001", "Pharmacie du Plateau", "PHARMACIE", "Dr Yao Kouassi", "+225 07 08 45 12 90", "contact@pharmacie-plateau.ci", "Boulevard Lagunaire, Plateau, Abidjan", True),
    ("CLI-0002", "CHU de Treichville", "STRUCTURE_SANTE", "Dr Aminata Bakayoko", "+225 27 22 44 90 10", "pharmacie@chu-treichville.ci", "Boulevard de Marseille, Treichville, Abidjan", True),
    ("CLI-0003", "Clinique La Providence", "STRUCTURE_SANTE", "Dr Konan Brou", "+225 27 22 48 31 00", "pharmacie@laprovidence.ci", "Rue des Jardins, Cocody, Abidjan", True),
    ("CLI-0004", "Pharmacie Sainte-Marie", "PHARMACIE", "Mme Adjoua Koffi", "+225 27 21 26 70 44", "saintemarie@pharma.ci", "Boulevard VGE, Marcory, Abidjan", False),
    ("CLI-0005", "Pharmacie Les Palmiers", "PHARMACIE", "M. Koffi N'Guessan", "+225 27 21 33 12 40", "lespalmiers@pharma.ci", "Avenue des Palmiers, Abobo, Abidjan", True),
)

# numero_lot, produit, fournisseur, peremption (jours), quantite, emplacement, statut
LOTS = (
    ("LOT-2026-A184", "PAR-1000", "FOU-001", 4, 300, "A-12", "DISPONIBLE"),
    ("LOT-2027-B310", "PAR-1000", "FOU-001", 330, 500, "A-12", "DISPONIBLE"),
    ("LOT-2026-C041", "AMO-500", "FOU-002", 90, 220, "B-04", "DISPONIBLE"),
    ("LOT-2027-C112", "AMO-500", "FOU-002", 420, 180, "B-04", "DISPONIBLE"),
    ("LOT-2026-K019", "AMO-500", "FOU-002", 260, 60, "C-02", "QUARANTAINE"),
    ("LOT-2028-D007", "OME-020", "FOU-003", 600, 500, "A-07", "DISPONIBLE"),
    ("LOT-2026-K021", "ART-020", "FOU-003", 25, 160, "C-02", "DISPONIBLE"),
    ("LOT-2027-G015", "PAR-500", "FOU-001", 400, 700, "A-09", "DISPONIBLE"),
    ("LOT-2027-H077", "IBU-400", "FOU-002", 200, 400, "B-11", "DISPONIBLE"),
    ("LOT-2027-J204", "CIP-500", "FOU-004", 500, 250, "B-07", "DISPONIBLE"),
    ("LOT-2026-F032", "SER-09", "FOU-004", -10, 50, "C-02", "PERIME"),
    ("LOT-2027-E021", "SER-09", "FOU-004", 540, 900, "C-03", "DISPONIBLE"),
)

# numero, client, statut, anciennete (jours), lignes (produit, quantité), remarques
COMMANDES = (
    ("CMD-2026-0151", "CLI-0001", "BROUILLON", 8, (("PAR-1000", 50), ("IBU-400", 30)), ""),
    ("CMD-2026-0152", "CLI-0005", "BROUILLON", 9, (("SER-09", 120),), "Livrer avant le 30 novembre."),
    ("CMD-2026-0149", "CLI-0002", "VALIDEE", 9, (("AMO-500", 10), ("PAR-500", 200)), ""),
    ("CMD-2026-0150", "CLI-0003", "VALIDEE", 9, (("OME-020", 60), ("CIP-500", 20)), ""),
    ("CMD-2026-0148", "CLI-0001", "EN_PREPARATION", 10, (("PAR-1000", 80),), ""),
    ("CMD-2026-0147", "CLI-0002", "PRETE", 11, (("CIP-500", 40),), ""),
    ("CMD-2026-0146", "CLI-0003", "EXPEDIEE", 12, (("PAR-500", 100),), ""),
    ("CMD-2026-0145", "CLI-0001", "LIVREE", 15, (("OME-020", 60),), ""),
    ("CMD-2026-0144", "CLI-0002", "LIVREE", 19, (("AMO-500", 40), ("PAR-1000", 120)), ""),
    ("CMD-2026-0143", "CLI-0005", "ANNULEE", 21, (("IBU-400", 20),), "Annulée à la demande du client."),
)


class Command(BaseCommand):
    help = "Charge les comptes, référentiels, stocks, commandes et livraisons de démonstration."

    @transaction.atomic
    def handle(self, *args, **options):
        maintenant = timezone.now()
        aujourd_hui = timezone.localdate()

        utilisateurs = self._comptes()
        produits = self._produits()
        fournisseurs = self._fournisseurs(produits)
        clients = self._clients()
        self._lier_comptes_clients(utilisateurs, clients)
        lots = self._lots(produits, fournisseurs, utilisateurs["m.diabate"], maintenant, aujourd_hui)
        self._commandes(clients, produits, utilisateurs, maintenant)
        self._rappel(lots["LOT-2026-F032"], utilisateurs["p.koffi"], maintenant)

        self.stdout.write(self.style.SUCCESS(
            "Données de démonstration prêtes : 8 comptes, 8 produits, 4 fournisseurs, "
            "5 clients, 12 lots, 10 commandes et leurs livraisons."
        ))

    def _comptes(self):
        utilisateurs = {}
        for identifiant, nom, email, role, fonction, admin in COMPTES:
            utilisateur, _ = Utilisateur.objects.get_or_create(identifiant=identifiant)
            utilisateur.nom = nom
            utilisateur.email = email
            utilisateur.role = role
            utilisateur.fonction = fonction
            utilisateur.statut = "ACTIF"
            utilisateur.is_staff = admin
            utilisateur.is_superuser = admin
            utilisateur.set_password(MOT_DE_PASSE)
            utilisateur.save()
            utilisateurs[identifiant] = utilisateur
        return utilisateurs

    def _produits(self):
        produits = {}
        for code, designation, forme, dosage, categorie, prix, seuil in PRODUITS:
            produit, _ = Produit.objects.update_or_create(
                code=code,
                defaults={
                    "designation": designation,
                    "forme": forme,
                    "dosage": dosage,
                    "categorie": categorie,
                    "prix_unitaire": prix,
                    "seuil_stock_minimal": seuil,
                    "actif": True,
                },
            )
            produits[code] = produit
        return produits

    def _fournisseurs(self, produits):
        fournisseurs = {}
        for code, nom, contact, telephone, email, adresse in FOURNISSEURS:
            fournisseur, _ = Fournisseur.objects.update_or_create(
                code=code,
                defaults={
                    "nom": nom,
                    "contact": contact,
                    "telephone": telephone,
                    "email": email,
                    "adresse": adresse,
                    "actif": True,
                },
            )
            # Un fournisseur peut livrer tout le catalogue de démonstration.
            fournisseur.produits.add(*produits.values())
            fournisseurs[code] = fournisseur
        return fournisseurs

    def _clients(self):
        clients = {}
        for code, nom, type_client, contact, telephone, email, adresse, actif in CLIENTS:
            client, _ = Client.objects.update_or_create(
                code=code,
                defaults={
                    "nom": nom,
                    "type": type_client,
                    "contact": contact,
                    "telephone": telephone,
                    "email": email,
                    "adresse": adresse,
                    "actif": actif,
                },
            )
            clients[code] = client
        return clients

    def _lier_comptes_clients(self, utilisateurs, clients):
        liens = {
            "pharmacie.plateau": "CLI-0001",
            "chu.treichville": "CLI-0002",
        }
        for identifiant, code_client in liens.items():
            utilisateur = utilisateurs[identifiant]
            utilisateur.client_id = clients[code_client].id
            utilisateur.save(update_fields=["client_id"])

    def _lots(self, produits, fournisseurs, magasinier, maintenant, aujourd_hui):
        lots = {}
        for numero, code_produit, code_fournisseur, jours, quantite, emplacement, statut in LOTS:
            lot, created = Lot.objects.update_or_create(
                numero_lot=numero,
                produit=produits[code_produit],
                defaults={
                    "fournisseur": fournisseurs[code_fournisseur],
                    "date_fabrication": aujourd_hui - timedelta(days=abs(jours) + 365),
                    "date_peremption": aujourd_hui + timedelta(days=jours),
                    "quantite_recue": quantite,
                    "statut": statut,
                    "emplacement": emplacement,
                    "date_reception": maintenant - timedelta(days=max(1, abs(jours) // 2)),
                },
            )
            MouvementStock.objects.get_or_create(
                lot=lot,
                type="ENTREE",
                reference=f"{numero}-INIT",
                defaults={
                    "quantite": quantite,
                    "motif": f"Réception {fournisseurs[code_fournisseur].nom}",
                    "date_mouvement": lot.date_reception,
                    "utilisateur": magasinier,
                },
            )
            lots[numero] = lot
        return lots

    def _commandes(self, clients, produits, utilisateurs, maintenant):
        commercial = utilisateurs["a.konan"]
        magasinier = utilisateurs["m.diabate"]
        livreur = utilisateurs["s.traore"]
        livraison_en_cours = None

        for numero, code_client, statut, anciennete, lignes, remarques in COMMANDES:
            date_commande = maintenant - timedelta(days=anciennete)
            commande, created = Commande.objects.get_or_create(
                numero=numero,
                defaults={
                    "client": clients[code_client],
                    "date_commande": date_commande,
                    "statut": statut,
                    "remarques": remarques,
                    "cree_par": commercial,
                    "date_validation": None if statut in ("BROUILLON", "ANNULEE") else date_commande + timedelta(hours=2),
                    "preparateur": magasinier if statut in ("EN_PREPARATION", "PRETE", "EXPEDIEE", "LIVREE") else None,
                },
            )
            if not created:
                continue

            total = 0
            for code_produit, quantite in lignes:
                produit = produits[code_produit]
                LigneCommande.objects.create(
                    commande=commande,
                    produit=produit,
                    quantite_demandee=quantite,
                    prix_unitaire=produit.prix_unitaire,
                )
                total += quantite * produit.prix_unitaire
            commande.montant_total = total
            commande.save(update_fields=["montant_total"])

            if statut in ("VALIDEE", "EN_PREPARATION"):
                self._reserver(commande)
            elif statut in ("PRETE", "EXPEDIEE", "LIVREE"):
                self._reserver(commande)
                self._prelever(commande, magasinier)
                if statut in ("EXPEDIEE", "LIVREE"):
                    livraison = self._livrer(commande, livreur, statut, date_commande, maintenant)
                    if statut == "EXPEDIEE":
                        livraison_en_cours = livraison

        if livraison_en_cours:
            tournee, _ = Tournee.objects.get_or_create(
                code="TRN-DEMO-001",
                defaults={
                    "date_tournee": timezone.localdate(),
                    "zone": "Plateau / Treichville",
                    "livreur": livreur,
                    "statut": "EN_COURS",
                },
            )
            LigneTournee.objects.get_or_create(tournee=tournee, livraison=livraison_en_cours, defaults={"ordre": 1})

    def _reserver(self, commande):
        for ligne in commande.lignes.select_related("produit"):
            allocations, _ = prelever_fefo(ligne.produit, ligne.quantite_demandee)
            reserve = sum(quantite for _, quantite in allocations)
            ligne.quantite_reservee = reserve
            ligne.save(update_fields=["quantite_reservee"])
            for lot, quantite in allocations:
                ReservationStock.objects.create(ligne=ligne, lot=lot, quantite=quantite)

    def _prelever(self, commande, magasinier):
        for ligne in commande.lignes.select_related("produit"):
            servi = 0
            for reservation in ligne.reservations.filter(active=True).select_related("lot"):
                lot = reservation.lot
                Prelevement.objects.create(
                    ligne=ligne,
                    lot=lot,
                    quantite=reservation.quantite,
                    confirme=True,
                    date_prelevement=commande.date_commande + timedelta(hours=24),
                )
                MouvementStock.objects.create(
                    lot=lot,
                    type="SORTIE",
                    quantite=reservation.quantite,
                    motif=f"Préparation commande {commande.numero}",
                    reference=commande.numero,
                    date_mouvement=commande.date_commande + timedelta(hours=24),
                    utilisateur=magasinier,
                )
                reservation.active = False
                reservation.save(update_fields=["active"])
                servi += reservation.quantite
            ligne.quantite_servie = servi
            ligne.save(update_fields=["quantite_servie"])

    def _livrer(self, commande, livreur, statut, date_commande, maintenant):
        livree = statut == "LIVREE"
        depart = date_commande + timedelta(hours=26)
        livraison = Livraison.objects.create(
            commande=commande,
            livreur=livreur,
            statut="LIVREE" if livree else "EN_COURS",
            date_depart=depart,
            date_livraison=depart + timedelta(hours=3) if livree else None,
            remarques="Reçu par le client." if livree else "",
        )
        for prelevement in Prelevement.objects.filter(ligne__commande=commande, confirme=True):
            LivraisonPrelevement.objects.create(
                livraison=livraison,
                prelevement=prelevement,
                quantite=prelevement.quantite,
            )
        commande.statut = statut
        commande.save(update_fields=["statut"])
        return livraison

    def _rappel(self, lot, pharmacien, maintenant):
        RappelLot.objects.get_or_create(
            lot=lot,
            defaults={
                "motif": "Défaut de conformité signalé par le fournisseur.",
                "date_rappel": maintenant - timedelta(days=2),
                "declenche_par": pharmacien,
                "statut": "EN_COURS",
                "quantite_retiree": 50,
            },
        )
