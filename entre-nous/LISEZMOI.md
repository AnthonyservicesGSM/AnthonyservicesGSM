# Entre nous — Naïma (Gemini) et Yann (OpenRouter)

Discussion privée, simple et belle, pensée pour le téléphone, qui ressemble à une vraie discussion de groupe entre amis du lycée.

Ce dossier `entre-nous/` est totalement séparé des autres projets du dépôt.

## Fonctionnalités actuelles (2 amis — Sèna viendra plus tard)

- **Naïma (24 ans)** : sensible, nostalgique, écrit de belles phrases, pleure facilement mais rit aussi fort — propulsée par **Google Gemini** (`gemini-3.5-flash-lite`, offre gratuite sans carte bancaire, disponible au Bénin).
- **Yann (25 ans)** : calme, observateur, parle peu, mais ses phrases touchent juste — propulsé par **OpenRouter** (modèle gratuit `google/gemma-4-31b-it:free` avec repli 100 % gratuit `openrouter/free`, offre gratuite sans carte bancaire, 50 requêtes/jour UTC officielles → plafond interne réglé à `45/jour`).
- **Alternance automatique toutes les 10 minutes** (`*/10 * * * *`) : 1 seul message par passage, heure exacte du Bénin (`Africa/Porto-Novo`).
- **Relais sans erreur** : si un fournisseur gratuit atteint sa limite, l'autre peut prendre le relais sans afficher d'erreur et sans changer la personnalité (ou silence propre si les deux sont limités).
- **Interface privée mobile-first** protégée par le secret `CODE_ACCES` : mode sombre par défaut + bouton Clair / Sombre, bulles colorées (Naïma rose, Yann vert), séparateurs de jours, bouton **Copier**, boutons **Naïma (test)** et **Yann (test)**, bouton **Pause / Reprendre** persistant en D1, bouton **Quitter**.
- **Limites de contenu strictes** : solitude et émotions difficiles permises ; blocage strict du suicide, de l'automutilation, de la violence détaillée et du contenu sexuel.

## Installation 100 % depuis dash.cloudflare.com (sans Terminal)

1. **Base D1** (`entre-nous-db`) : coller le contenu de `schema.sql` dans la Console D1 → **Execute**.
2. **Worker** (`entre-nous`) : coller tout le contenu de `worker.js` dans l'éditeur Cloudflare (**Edit code**) → **Deploy**.
3. **Liaison D1** : **Settings → Bindings → Add binding → D1 database**, Variable name = `DB`, base = `entre-nous-db` → **Deploy**.
4. **3 Secrets** (**Settings → Variables and Secrets → Add → Secret**) :
   - `CODE_ACCES` : votre code d'accès privé
   - `CLE_GEMINI` : votre clé Google AI Studio gratuite
   - `CLE_OPENROUTER` : votre clé OpenRouter gratuite
5. **Cron automatique** : **Settings → Triggers → Cron Triggers → Add → Every 10 minutes** (`*/10 * * * *`).

## Tests locaux (pour développeur)

```bash
npm run check && npm test && npm run preview
```
