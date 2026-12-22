# Café Delmar Cotonou — Site vitrine & visite 3D

Site vitrine officiel de **Café Delmar Cotonou** : cuisine locale et grillades au feu de bois à Cotonou.

## Ouvrir le site

Le fichier `index.html` est **autonome** (Three.js, les vraies photos, le logo, les polices et les styles sont embarqués) :

- **En ligne (GitHub Pages)** : `https://anthonyservicesgsm.github.io/AnthonyservicesGSM/cafe-delmar-cotonou/`
- **En local simple** : ouvrir directement `index.html` dans un navigateur récent avec WebGL (même hors-ligne).
- **Avec un serveur local HTTP** :
  ```bash
  cd cafe-delmar-cotonou
  python3 -m http.server 4173
  ```
  puis ouvrir `http://localhost:4173/`.

## Fonctionnalités principales

- **Vraie visite 3D guidée par le défilement** sur 6 chapitres (l’enseigne, la grande véranda sous les paillotes, le bar, la braise, le salon bambou, la terrasse des soirées) : déplacement de caméra sur courbes continues, éclairage évolutif du jour vers la nuit, pastilles interactives reliées au menu ou à la galerie, cadres 3D cliquables, ambiance lumineuse réglable (Auto / Jour / Soir / Nuit) et mode « Visite auto ».
- **Menu complet en texte lisible sur la page** (aucun PDF), 18 plats et boissons répartis en 4 catégories filtrables, tarifs indicatifs en FCFA clairement mentionnés, et 3 plats phares illustrés des vraies photos.
- **Galerie des 12 photos réelles** envoyées pour le restaurant (jamais recadrées ni étirées), filtres Plats et boissons / Atmosphère, lightbox au clavier (flèches, Échap) et au glissé tactile.
- **Commande simple via WhatsApp** : ajout de plats avec quantités, choix « Sur place » ou « À emporter », total estimé, envoi du récapitulatif sur le WhatsApp officiel `01 92 59 67 16` (`wa.me/2290192596716`).
- **Réservation via WhatsApp** par formulaire rapide ou bouton direct, appel téléphonique en un clic.
- **Infos officielles uniquement** : `Ouvert · Ferme à 02:00` (horaire de fermeture affiché sur la fiche), `Cotonou`, repère Plus Code `9928+J7 Cotonou`, note `5,0` (1 avis) et avis d’Hermès Savi (« Belle expérience », « Cuisine : 5 »). Aucun quartier, aucune rue ni heure d’ouverture inventés.
- **Robustesse hors-ligne et sans WebGL** : secours automatique des images et du logo en données embarquées (fonctionne dans une iframe sandboxée sans réseau ou un fichier ouvert directement) ; si WebGL est indisponible, un crossfade de photos réelles prend le relais en fond tout en gardant menu, réservation et commande fonctionnels. Le menu complet reste lisible en texte même avec JavaScript désactivé.

## Structure des sources et reconstruction

```text
index.html            version autonome générée (contenu complet pré-généré + CSS + polices + JS inline)
css/style.css         feuille de style complète (source du CSS inline)
js/main.js            application principale (menu, commande, lightbox, réservation, scène 3D, pastilles)
js/data/              données officielles, menu et images embarquées pour le secours hors-ligne
js/camera/            keyframes des 6 chapitres et pilote de caméra au défilement (ScrollTour)
js/scene/             construction de la scène 3D (architecture bambou, paillotes, bar, grillades, cour, lumières)
js/ui/menuHtml.js     gabarits HTML partagés du menu et de la galerie (pré-rendu et interactif)
assets/images/        les 12 photos authentiques du restaurant
assets/brand/         logo officiel rond en SVG (assets/brand/logo.svg) et favicon
assets/fonts/         polices WOFF2 (Fraunces et Plus Jakarta Sans, licence SIL Open Font License)
scripts/build.mjs     génère index.html autonome à partir des sources ci-dessus
```

Pour régénérer `index.html` après modification des sources :

```bash
npm install --no-save esbuild   # dans ce dossier (si esbuild n'est pas déjà installé)
node scripts/build.mjs
```
