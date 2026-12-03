# Pharma Distribution Manager — DPCI

Interface web de gestion de la distribution pharmaceutique (projet **DPCI — Atelier GL 19**).
Le dépôt regroupe l'interface **React** (à la racine) et l'API **Django REST Framework** (`backend/`).

L'application couvre l'ensemble du cycle métier : commandes clients, préparation des commandes en FEFO, livraisons, retours, stock par lot, réception, inventaires, traçabilité, rappels de lots, référentiels, administration et espace client.

> **Intégration active.** Le frontend parle par défaut à l'API Django (`backend/`) via le proxy Vite `/api`. Le faux serveur [MSW](https://mswjs.io) reste disponible pour une démonstration sans backend avec `VITE_MSW=true`.

## Stack

| Domaine | Outils |
|---|---|
| Interface | React 19, TypeScript |
| Build | Vite 8 |
| Routage / données | TanStack Router, TanStack Query |
| Styles | Tailwind CSS 4, jetons de design maison (clair / sombre) |
| API | Django 5.2, Django REST Framework, PostgreSQL 16 |
| Faux serveur (optionnel) | MSW 3 |
| Tests | Vitest, tests Django |

## Démarrage

Prérequis : **Node.js 20.19+** ou **22.12+**, **Python 3.12+** et **PostgreSQL 16**.

### 1. API Django

```powershell
cd backend
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env      # adapter PostgreSQL (base, utilisateur, port)
python manage.py migrate
python manage.py seed_demo  # comptes, produits, stocks, commandes et livraisons de démo
python manage.py runserver 8001
```

- Santé de l'API : <http://127.0.0.1:8001/api/health/>
- Administration : <http://127.0.0.1:8001/admin/>

### 2. Interface React

Dans un second terminal, à la racine :

```bash
npm install
npm run dev
```

Ouvrir <http://localhost:5173>. Vite proxifie `/api` vers `http://127.0.0.1:8001`.

### Mode démo sans backend

```bash
copy .env.example .env
# mettre VITE_MSW=true dans .env
npm install
npm run dev
```

Le faux serveur répond alors à tous les appels `/api` avec les données de `src/mocks/`.

## Scripts

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build` | Vérification TypeScript + build de production dans `dist/` |
| `npm run preview` | Prévisualisation du build |
| `npm run typecheck` | Vérification TypeScript seule |
| `npm test` | Tests unitaires (Vitest) |

## Tests

```bash
npm run typecheck   # TypeScript
npm test            # 59 tests Vitest
npm run build       # build de production

cd backend
python manage.py test                     # tests Django (17)
python manage.py makemigrations --check   # aucune migration manquante
```

## Backend

Le backend Django REST Framework + PostgreSQL se trouve dans [`backend/`](backend/README.md) : authentification par jeton, référentiels, stock et FEFO, commandes, livraisons et retours, qualité, traçabilité, tableaux de bord et rapports.

```bash
cd backend
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env      # renseigner les paramètres PostgreSQL
python manage.py migrate
python manage.py seed_demo  # jeu de données de démonstration (idempotent)
python manage.py runserver 8001
```

- Santé de l'API : <http://127.0.0.1:8001/api/health/>
- Administration : <http://127.0.0.1:8001/admin/>
- Détail des routes, permissions et règles métier : [`backend/README.md`](backend/README.md)

Le frontend appelle cette API par défaut, via le proxy Vite `/api` → `http://127.0.0.1:8001`. Pour revenir à une démo sans backend, définir `VITE_MSW=true` dans `.env` (voir `src/main.tsx`).

## Comptes de démonstration

Mot de passe commun : **`demo1234`**. Un clic sur un compte dans la page de connexion remplit le formulaire.

| Identifiant | Rôle | Usage |
|---|---|---|
| `admin` | Administrateur | Vue globale, comptes, paramètres |
| `a.konan` | Responsable commerciale | Création et validation des commandes, clients |
| `p.koffi` | Pharmacien responsable | Contrôle, validation, préparation, rappels |
| `m.diabate` | Responsable magasin | Réception, stock, préparation, expédition |
| `a.yao` | Préparatrice | Préparation des commandes |
| `s.traore` | Livreur | Tournées et confirmation de livraison |
| `pharmacie.plateau` | Client (pharmacie) | Commandes et suivi dans l'espace client |
| `chu.treichville` | Client (structure de santé) | Commandes et suivi dans l'espace client |

## Écrans

Commandes, préparation, livraisons, retours, stock par lot, réception, inventaires, traçabilité, rappels de lots, alertes, rapports, clients, produits, fournisseurs, utilisateurs, paramètres, journal d'activité et espace client.
Les accès dépendent du rôle : la matrice des droits est centralisée dans `src/domain/permissions.ts`.

## Structure

```text
├── public/            Ressources statiques et service worker MSW
├── src/
│   ├── api/           Appels HTTP et types du domaine
│   ├── app/           Routeur, navigation, session
│   ├── components/    Composants d'interface réutilisables
│   ├── domain/        Règles métier (statuts, FEFO, permissions, rôles)
│   ├── features/      Écrans par domaine fonctionnel
│   ├── lib/           Utilitaires
│   ├── mocks/         Faux serveur et données de démonstration
│   └── styles/        Jetons de design et styles globaux
├── tests/             Tests unitaires
├── docs/              Cahier des charges et diagrammes UML
└── backend/           API Django REST Framework + PostgreSQL
```

## Documentation

- [Cahier des charges](docs/Cahier_des_charges_DPCI_Atelier_GL19.docx)
- [Diagrammes UML](docs/diagrammes-uml)
- [Maquettes Figma](https://www.figma.com/design/opNROc0MskFx7J8W2Gg0uR/DPCI---Maquettes?t=7v5Xy6XDh2vJJUwn-1)

## Ancienne version

Un premier prototype d'interface avait été réalisé en Django (templates + HTMX/Alpine.js), sans backend réel.
Il est conservé intact pour référence :

- branche [`archive/frontend-django`](../../tree/archive/frontend-django)
- étiquette `v1-django`

L'application React de ce dépôt le remplace et couvre davantage d'écrans.
