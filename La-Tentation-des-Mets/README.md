# La Tentation des Mets

Site vitrine du restaurant (2 rue de l’Observatoire, 29200 Brest). La page défile et la caméra avance : la façade, le bar, la salle, la carte posée sur la table, les photos au mur, les avis, puis les horaires devant l’entrée.

Adresse, une fois le site sur `main` : <https://anthonyservicesgsm.github.io/AnthonyservicesGSM/La-Tentation-des-Mets/>

## Modifier le contenu

Tout le texte est dans `index.html`, aucune reconstruction n’est nécessaire.

| Pour changer | Où |
| --- | --- |
| Un plat, un prix | Les quatre menus : `m-fete` (31 décembre), `m-soir`, `m-midi`, `m-tentation` |
| Les menus dessinés dans la 3D | Le panneau de la façade et la carte posée sur la table sont des images : modifier `menus()` dans `source/scene3d/textures.py`, puis lancer `python textures.py menus` dans ce dossier |
| Les horaires | `semaine` pour une semaine particulière, puis « Horaires habituels ». Reporter aussi les horaires habituels dans `openingHours`, en haut du fichier, lu par Google |
| Un contenu daté | `data-fin="AAAA-MM-JJ"` : le bloc disparaît le lendemain (heure de Paris). Les horaires du 21 au 27 décembre et le menu du 31 l’utilisent |
| La réservation | `data-whatsapp=""`, tout en haut : y mettre un numéro WhatsApp au format international sans « + » (`33612345678`). Les boutons ouvrent alors WhatsApp, et le téléphone reste proposé. Vide, ils lancent un appel au 02 98 85 22 72 |
| Une photo | `photos/nom.webp` (1400 px au plus) et `photos/nom-cadre.webp` (760 px au plus), puis la ligne correspondante de la liste `grille` |

## Appareils

- La 3D demande WebGL 2. Sans WebGL 2, ou sans carte graphique, le même contenu s’affiche sur une image de la façade, avec les photos en grille.
- Sur un appareil lent, la définition baisse toute seule. Avec l’économie de données ou très peu de mémoire, les textures sont plus légères.
- Avec le réglage « animations réduites », la caméra change de place en fondu, sans déplacement.

## Lancer en local

```bash
npm run dev   # à la racine du dépôt, puis http://localhost:4173/La-Tentation-des-Mets/
node tests/tentation.mjs
```

## Vérifier

```bash
cd La-Tentation-des-Mets/source
npm install
npm run essais                  # dans un vrai navigateur ; environ 10 minutes sur deux cœurs
npm run essais -- page dates    # une partie seulement
npm run captures -- 390x844@2 accueil,salle+.4,infos vues.png
```

- `essais.mjs` contrôle la mise en page à 65 tailles d’écran, avec et sans 3D, puis les menus, la réservation, les photos, le bouton Retour, la rotation du téléphone, le zoom, les appareils lents et la perte de la carte graphique. Le code de sortie est 1 en cas d’échec.
- `captures.mjs` réunit plusieurs moments de la visite dans une seule image. Ses options sont en haut du fichier.
- Un navigateur déjà installé s’indique avec la variable `CHROMIUM`.

## Reconstruire

Seulement après une modification de `source/`.

```bash
cd La-Tentation-des-Mets/source
npm install
npm run build     # app.js, monde.js, chunk.js
npm run images    # facade.webp, facade-portrait.webp et partage.jpg, tirées de la 3D, et les icônes
```

La scène est décrite dans `source/scene3d/` et calculée avec Blender (module Python `bpy` 4.5, plus `numpy`, `scipy`, `shapely`, `pillow`, `fonttools` et `brotli`). L’éclairage est calculé une fois pour toutes, puis enregistré dans `3d/`.

```bash
cd La-Tentation-des-Mets/source/scene3d
python textures.py                       # textures ; « menus » en argument ne refait que les menus de la 3D
python bake.py 2048 64 256 vc,int,ext    # lumière : environ 25 minutes sur deux cœurs
python export.py                         # géométrie
python lightmaps.py                      # lumière débruitée et compressée
cd .. && npm run modele                  # 3d/restaurant.glb
```

`python logo.py` refait `logo.svg`, `icone.svg` et `sapin.svg`.

Changer une couleur (en haut de `scene.py`) demande `export.py`, `lightmaps.py` et `npm run modele`, avec le résultat de `bake.py` encore présent dans le dossier de travail (`TENTATION_TRAVAIL`, sinon `tentation-3d` dans le dossier temporaire).

## Origine des éléments

- Fournis par le restaurant : photos, menu du 31 décembre, horaires du 21 au 27 décembre 2026, adresse, téléphone et avis de la fiche Google. Les photos, petites à l’origine, ont été agrandies par un modèle d’image : les détails fins sont reconstitués.
- Relevés sur des sources publiques, à valider par le restaurant : menus du soir, du midi et Tentation avec leurs prix, horaires habituels, phrase d’accroche, citation du Guide MICHELIN, toque Gault&Millau.
- Salle et façade 3D : modélisées d’après des photos du restaurant. Le tableau fleuri a été généré par IA.
- Three.js 0.171.0 et meshoptimizer, licence MIT. Polices Arapey, Lora et Urbanist, licence SIL OFL. Textes dans `licences/`.
