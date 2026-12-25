# Entre nous

Une discussion entre deux amis d’enfance de Cotonou, générée automatiquement :

- **Naïma** (24 ans) — écrite par Gemini (Google AI Studio, offre gratuite)
- **Yann** (25 ans) — écrite par OpenRouter (modèles gratuits uniquement)

Un message est ajouté toutes les 10 minutes par GitHub Actions, sauf entre 01h et 06h (heure du Bénin).
La page publique se met à jour toute seule.

## Structure

| Fichier | Rôle |
|---|---|
| `public/index.html`, `public/style.css`, `public/app.js` | La page publique (GitHub Pages) |
| `public/data/conversation.json` | La discussion (mise à jour par le robot) |
| `scripts/tour-github.mjs` | Écrit UN message par passage |
| `scripts/test-github.mjs` | Tests automatiques (sans appel réseau) |
| `.github/workflows/entre-nous.yml` | Planification toutes les 10 minutes + mise en ligne |
| `src/` | Personnalités, filtre de contenu, fournisseurs Gemini et OpenRouter |

## Mise en place (une seule fois)

1. **Ajouter les clés en secrets** : *Settings → Secrets and variables → Actions → New repository secret*.
   - Nom : `CLE_GEMINI` — valeur : votre clé Google AI Studio
   - Nom : `CLE_OPENROUTER` — valeur : votre clé OpenRouter
   - Ne jamais écrire une clé dans un fichier de ce dépôt.
2. **Activer la page** : *Settings → Pages → Build and deployment → Source : GitHub Actions*.
3. **Lancer le premier tour** : onglet *Actions → Entre nous → Run workflow*.

Le lien de la page s’affiche ensuite dans l’onglet *Actions* (job « Mettre la page en ligne »).

## Mettre en pause

Modifier `public/data/conversation.json` et remplacer `"pause": false` par `"pause": true`, puis enregistrer.
Remettre `false` pour reprendre.

## Limites à connaître

- Les tours sont planifiés par GitHub toutes les 10 minutes, mais GitHub peut les décaler de quelques minutes.
- Le dépôt est **public** (requis pour GitHub Pages gratuit) : toute la discussion est visible par tous.
  Ne jamais y mettre de données personnelles.
- Quotas gratuits : Gemini limité à 130 requêtes par jour et OpenRouter à 45 par jour, comptés par le script.
  Quand une limite est atteinte, l’autre IA prend le relais avec la même personnalité, sans message d’erreur.
