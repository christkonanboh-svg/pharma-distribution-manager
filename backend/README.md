# Backend DPCI — Django REST Framework + PostgreSQL

Backend REST du projet DPCI, construit pour respecter le cahier des charges et les contrats TypeScript du frontend React du même dépôt. Le frontend est intégré : il appelle cette API via le proxy Vite `/api` (voir le [README racine](../README.md)). Le faux serveur MSW reste disponible en option (`VITE_MSW=true`) pour une démonstration sans base de données.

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

## Installation locale (Windows PowerShell)

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env      # adapter PostgreSQL (base, utilisateur, port)
python manage.py migrate
python manage.py seed_demo  # jeu de données de démonstration (idempotent)
python manage.py check
```

Le fichier `.env` local doit contenir les paramètres de votre PostgreSQL. Exemple pour l'installation locale utilisée dans ce projet :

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

Ne jamais publier le fichier `.env` (il est ignoré par Git). La base et les comptes de démonstration sont créés par `migrate` puis `seed_demo`.

Démarrage :

```powershell
python manage.py runserver 8001
```

Administration : `http://127.0.0.1:8001/admin/`
Santé API : `http://127.0.0.1:8001/api/health/`

## Jeu de données de démonstration

```powershell
python manage.py seed_demo
```

La commande est **idempotente** : elle peut être rejouée sans dupliquer les données. Elle crée ou met à jour :

- 8 comptes (mot de passe `demo1234`) : `admin`, `a.konan`, `p.koffi`, `m.diabate`, `a.yao`, `s.traore`, `pharmacie.plateau`, `chu.treichville` ;
- 8 produits, 4 fournisseurs, 5 clients (dont deux comptes client liés à leur fiche) ;
- 12 lots (dont un périmé et un en quarantaine), leurs mouvements d'entrée et un rappel de lot ;
- 10 commandes couvrant tous les statuts, avec réservations, prélèvements et livraisons ;
- une tournée affectée au livreur.

## Contrats API

Toutes les routes métier sont sous `/api`, sans slash terminal. La racine `/` renvoie un simple annuaire JSON (`/api/`, `/api/health/`, `/admin/`). Authentification : `Authorization: Token <jeton>`. Les listes utilisent la pagination `{count,next,previous,results}`. Les UUID sont des chaînes et les champs JSON sont en `snake_case`.

**Pagination** : `page` (défaut `1`) et `page_size` (défaut `200`, maximum `1000`). La taille par défaut élevée évite d'imposer une UI de pagination au frontend ; les écrans qui en ont besoin demandent une taille explicite (`/lots?page_size=6`).

**Filtres principaux** : `search` sur les référentiels, `categorie` sur les produits, `type` sur les clients (`PHARMACIE`, `STRUCTURE_SANTE`), `statut` multi-valeurs sur les commandes (`?statut=VALIDEE,EN_PREPARATION`), `statut`/`produit` sur les lots.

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

## Permissions (contrôlées côté serveur)

La matrice de référence est `src/domain/permissions.ts` du frontend ; l'API applique les mêmes règles :

| Action | Rôles autorisés |
|---|---|
| Produits (écriture) | `ADMINISTRATEUR`, `MAGASINIER`, `PHARMACIEN` |
| Fournisseurs (écriture) | `ADMINISTRATEUR`, `MAGASINIER`, `PHARMACIEN` |
| Clients (écriture) | `ADMINISTRATEUR`, `RESPONSABLE_COMMERCIAL` |
| Valider une commande | `RESPONSABLE_COMMERCIAL`, `PHARMACIEN` |
| Préparer / confirmer la préparation | `MAGASINIER`, `PHARMACIEN` |
| Expédier | `ADMINISTRATEUR`, `MAGASINIER` |
| Réception / inventaire / changement de statut de lot | `MAGASINIER`, `PHARMACIEN` |
| Confirmer une livraison | `ADMINISTRATEUR`, `LIVREUR` |
| Retourner une livraison | `ADMINISTRATEUR`, `LIVREUR` |
| Traiter une alerte | `ADMINISTRATEUR`, `RESPONSABLE_COMMERCIAL`, `MAGASINIER`, `PHARMACIEN` |
| Créer un rappel | `PHARMACIEN` |
| Notifier un client d'un rappel | `ADMINISTRATEUR`, `PHARMACIEN` |

Un `LIVREUR` ne voit que ses propres livraisons et les commandes de ses tournées (`/livraisons`, `/tableau-de-bord`). Le portail `/client/*` est réservé aux comptes `CLIENT` liés à une fiche active.

## Tests automatisés

```powershell
python manage.py test
python manage.py makemigrations --check   # doit répondre « No changes detected »
```

Les 17 tests couvrent l'authentification, les référentiels, les permissions, les règles FEFO, les lots périmés, les lots en quarantaine, le cycle de réservation de commande et le portail client.

## Notes de livraison

- Le dépôt ne contient ni données réelles, ni secrets, ni base locale : `.env`, `.venv`, `__pycache__` et les fichiers SQLite sont ignorés.
- Les migrations des modules sont versionnées dans `apps/*/migrations/`. En cas de nouveau modèle, générer puis committer la migration (`python manage.py makemigrations`).
- Le backend et le frontend ont été vérifiés ensemble : `manage.py test`, `npm run typecheck`, `npm test`, `npm run build` et un smoke test des principales routes API.
