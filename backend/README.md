# Backend DPCI — Django REST Framework + PostgreSQL

Backend REST du projet DPCI, construit pour respecter le cahier des charges et les contrats TypeScript du frontend React fourni. Le frontend n'est pas inclus et n'a pas été modifié. Le faux serveur MSW du frontend doit rester activé jusqu'à validation complète et accord explicite pour l'intégration.

## Périmètre implémenté

- Authentification DRF Token et gestion des utilisateurs avec UUID et six rôles.
- Référentiels : produits, catégories, fournisseurs (avec produits fournis), clients.
- Stock : lots, réceptions, mouvements inaltérables, inventaires et ajustements justifiés.
- Calcul du stock disponible : exclusion des lots expirés, quarantaine, retrait et réservations actives.
- FEFO : allocation des lots disponibles par date de péremption croissante, sous transaction et verrouillage des lots.
- Commandes : brouillon, validation avec réservation partielle, préparation, confirmation, reliquat, expédition et annulation autorisée.
- Livraisons : affectation livreur, suivi, confirmation, retours avec décision (quarantaine, remise en stock ou retrait), tournées par zone et bon de livraison en JSON imprimable.
- Qualité : alertes de péremption et de seuil minimal, traitement des alertes, rappels, notifications des clients livrés.
- Traçabilité : historique de mouvements, clients livrés par lot et export CSV.
- Tableau de bord, rapports ventes et pertes.
- Journal d'audit des mutations API sensibles.
- Administration Django pour les référentiels, stocks, commandes, qualité et audit.

## Règles métier couvertes

- FEFO : les lots sont choisis par date de péremption puis date de réception.
- Un lot périmé n'est jamais vendable ni prélevable.
- Les quantités réservées sont retirées du stock disponible.
- Un mouvement de stock n'est pas modifiable ou supprimable par l'API ; les corrections passent par un ajustement motivé.
- Une réception exige un numéro de lot, une date de péremption et une quantité positive.
- Un rappel bloque immédiatement le lot, retire son reliquat et construit la liste des clients ayant reçu ce lot sur des commandes livrées.
- Les statuts de commande ne peuvent pas être ramenés en arrière ; l'annulation est limitée aux commandes brouillon ou validées, avant préparation.
- Les retours clients sont mis en quarantaine par défaut ; une décision explicite peut autoriser la remise en stock ou le retrait.
- Les autorisations sont contrôlées côté serveur selon les rôles, pas seulement dans l'interface.

## Rôles

`ADMINISTRATEUR`, `RESPONSABLE_COMMERCIAL`, `MAGASINIER`, `LIVREUR`, `PHARMACIEN`, `CLIENT`.

Pour relier un compte `CLIENT` à sa fiche client, renseigner `client_id` dans l'administration Django (UUID de la fiche client). Un compte client sans fiche liée ne peut pas utiliser le portail client.

## Installation / mise à niveau Windows PowerShell

Conserver le dossier `.venv`, le fichier `.env` et la base PostgreSQL déjà créée. Remplacer les fichiers du projet par ceux de cette archive, sans écraser `.env`.

```powershell
.venv\Scripts\activate
pip install -r requirements.txt
python manage.py check
python manage.py makemigrations
python manage.py migrate
python manage.py check
```

Le fichier `.env` local doit conserver les paramètres de votre PostgreSQL. Exemple pour l'installation locale utilisée dans ce projet :

```dotenv
DJANGO_SECRET_KEY=une-cle-locale-longue-et-aleatoire
DJANGO_DEBUG=True
DJANGO_ALLOWED_HOSTS=127.0.0.1,localhost
DB_NAME=dpci_db
DB_USER=postgres
DB_PASSWORD=votre-mot-de-passe
DB_HOST=127.0.0.1
DB_PORT=5433
CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

Ne jamais publier le fichier `.env`. Le compte superutilisateur déjà créé et les données PostgreSQL sont conservés. Ne pas recréer la base.

Démarrage :

```powershell
python manage.py runserver 8001
```

Administration : `http://127.0.0.1:8001/admin/`
Santé API : `http://127.0.0.1:8001/api/health/`

## Contrats API

Toutes les routes métier sont sous `/api`, sans slash terminal. Authentification : `Authorization: Token <jeton>`. Les listes utilisent la pagination DRF `{count,next,previous,results}`. Les UUID sont des chaînes et les champs JSON sont en `snake_case`.

| Domaine | Routes principales |
|---|---|
| Authentification | `POST /auth/connexion`, `GET /auth/moi`, `POST /auth/deconnexion` |
| Utilisateurs | `/utilisateurs` (GET, POST, PATCH détail) |
| Produits | `/produits`, `/produits/categories` |
| Fournisseurs / clients | `/fournisseurs`, `/clients` |
| Lots / stock | `/lots`, `/lots/{id}/mouvements`, `POST /lots/{id}/statut`, `POST /receptions`, `POST /inventaires` |
| Commandes | `/commandes`, `/commandes/disponibilite`, actions `valider`, `annuler`, `preparer`, `preparation`, `confirmer-preparation`, `expedier` |
| Livraisons | `/livraisons`, `/livraisons/{id}/livrer`, `/livraisons/{id}/retourner`, `/livraisons/{id}/bon`, `/livreurs`, `/tournees` |
| Qualité | `/alertes`, `/alertes/traiter`, `/rappels`, `/rappels/{id}/cloturer`, `/rappels/{id}/clients/{client}/notifier` |
| Traçabilité | `/tracabilite/lots/{id}`, `/tracabilite/lots/{id}/export.csv`, `/tracabilite/clients/{id}` |
| Client | `/client/moi`, `/client/catalogue`, `/client/commandes`, `/client/commandes/{id}`, `/client/commandes/{id}/annuler` |
| Pilotage | `/tableau-de-bord`, `/rapports/ventes`, `/rapports/pertes` |

## Tests automatisés

Après génération et application des migrations, exécuter :

```powershell
python manage.py test
```

Les tests présents couvrent l'authentification, les référentiels, les permissions, les règles FEFO, les lots périmés, les lots en quarantaine et le cycle de réservation de commande. La recette fonctionnelle complète (parcours navigateur, intégration du frontend et jeux de données) reste à effectuer dans l'environnement local après cette étape.

## Notes de livraison

- Cette archive contient le code source complet du backend et les tests ; elle ne contient pas de données réelles ni de secrets.
- Les nouvelles migrations des modules ajoutés sont générées localement par `python manage.py makemigrations`, puis appliquées par `python manage.py migrate`.
- Le développement et la compilation syntaxique ont été vérifiés. Les tests Django/PostgreSQL doivent être exécutés dans l'environnement Windows du projet avant de considérer la recette comme validée.
