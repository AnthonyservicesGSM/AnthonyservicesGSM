# Minuit au Salon

Un salon de Noël en 3D, un vœu à accrocher au sapin et le compte à rebours du 1er janvier 2027.

**Visiter : https://anthonyservicesgsm.github.io/AnthonyservicesGSM/minuit-au-salon/**

Mode test (simuler la date, voir le final tout de suite) : ajouter `?test=1` à l'adresse, puis ouvrir les réglages.

## Commandes de jeu

| | Téléphone | Clavier | Manette |
|---|---|---|---|
| Marcher | joystick à gauche | ZQSD, WASD ou flèches | stick gauche |
| Regarder | glisser un doigt | glisser la souris | stick droit |
| Utiliser, ouvrir | Carré | E | Carré / X |
| Valider, fermer | Croix | Entrée ou Espace | Croix / A |
| Annuler, courir (maintenir) | Rond | Échap, C (courir : Maj) | Rond / B |
| Mes vœux | Triangle | Tab ou I | Triangle / Y |

## Modifier le site

1. Installer Node.js 22 ou plus récent (bouton « LTS ») : https://nodejs.org
2. Installer Git : https://git-scm.com/downloads
3. Ouvrir un terminal et taper :

```bash
git clone https://github.com/AnthonyservicesGSM/AnthonyservicesGSM.git
cd AnthonyservicesGSM/minuit-au-salon/source
npm install      # une seule fois : installe les outils
npm run dev      # lance le site sur http://localhost:5173
```

## Publier une modification

```bash
npm run build    # fabrique le site dans le dossier minuit-au-salon
```

Puis envoyer le résultat sur GitHub :

```bash
git add ..
git commit -m "Mise à jour de Minuit au Salon"
git push
```

GitHub Pages met le site à jour en une à deux minutes.

## Vérifier

```bash
npm test               # règles, plan, compte à rebours
npm run test:e2e       # parcours complet dans un vrai Chromium (Linux), après npm run build
```

## Fichiers

```
index.html, app/, assets/, basis/, logo/   site publié (fabriqué par npm run build, ne pas modifier à la main)
source/index.html                          page et interface
source/src/main.ts                         démarrage et assemblage
source/src/noyau/                          plan, horloge, mémoire, sons, rendu, bus d'événements
source/src/monde/                          architecture, lumière, décor, cheminée, train, extérieur, feux d'artifice
source/src/sapin/  compte/  voeux/         sapin et décorations du jour, compte à rebours, cartes de vœux
source/src/joueur/                         personnage, commandes, caméra, collisions
source/src/interactions/                   système commun : un objet = une fiche dans objets.ts
source/src/interface/                      écrans, panneaux, réglages, icônes
source/src/final.ts                        déroulé de minuit
source/public/                             modèles, textures, lumière pré-calculée, logo
source/outils/                             scripts qui fabriquent les modèles, la lumière et le logo
source/tests/                              tests automatiques
```

Après une modification de `plan.ts`, `architecture.ts` ou `poses.ts`, relancer `npm run assets:lumiere` (environ 6 minutes) pour recalculer la lumière.

Crédits et licences : [CREDITS.txt](CREDITS.txt).
