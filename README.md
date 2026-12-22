# Coffee Container — visite 3D immersive

Une expérience WebGL plein écran, inspirée de la photo fournie : un café aménagé dans un conteneur maritime noir nervuré, avec porte vitrée, façade panoramique, passe-plat, mobilier bois et éclairage chaleureux.

## Lancer en local

Prérequis : Python 3 et un navigateur récent avec WebGL.

```bash
npm run dev
```

Puis ouvrir <http://localhost:4173>. Les modules ES et WebGL nécessitent un serveur HTTP ; ouvrir `index.html` directement depuis le système de fichiers ne suffit pas.

Vérifier la syntaxe des modules et exécuter le test de fumée 3D :

```bash
npm run check
npm test
```

## Commandes

- **Ordinateur** : cliquer sur « Entrer dans le café », puis `ZQSD` ou `WASD` pour marcher, souris pour regarder, `Maj` pour accélérer, `E` pour la porte ou lire une note, `L` pour l'éclairage, `P` pour écrire et Échap pour annuler/libérer le pointeur.
- **Téléphone/tablette** : joystick à gauche, glisser sur l'image 3D pour regarder ; les boutons à droite servent à interagir et écrire.
- Le panneau d'ambiance contrôle l'heure, le cycle automatique et les lampes.

## Architecture

```text
index.html                         HUD sémantique, modales et contrôles tactiles
css/style.css                      identité Liquid Glass responsive, animations et états
js/main.js                         moteur de rendu, boucle, cycle et orchestration
js/scene/environment.js            ciel GLSL, soleil, lune, étoiles, nuages, herbe, clôture
js/scene/coffeeContainer.js        shell 3D, baies, porte, passe-plat et intérieur détaillé
js/scene/textures.js                matériaux et textures PBR générés sur canvas
js/controls/playerController.js   FPS inertiel, pointer lock, joystick et collisions AABB
js/systems/paperSystem.js          création, placement, lecture et stockage local des mots
js/systems/audioSystem.js          effets sonores Web Audio synthétisés
js/ui/hudManager.js                commandes, modales, annonces et panneau de visite
js/vendor/three.module.min.js     Three.js 0.171.0 (licence MIT jointe)
js/vendor/three.core.min.js       cœur partagé requis par Three.js 0.171.0
assets/container-reference.jpeg   image de référence fournie
```

### Notes et persistance

Chaque mot est rendu sur une texture Canvas haute résolution et enregistré dans `localStorage` sous `coffee-container.notes.v1`. Il reste sur le même navigateur/appareil et n'est pas partagé entre visiteurs. `PaperRepository` constitue l'adaptateur de persistance : ses méthodes `load()` et `save()` peuvent être remplacées par des appels Firebase Firestore ou Supabase pour activer un stockage partagé.

### Modèle et performances

Le modèle 3D est assemblé à l'échelle métrique, directement dans Three.js, avec matières PBR, textures générées, ombres PCF douces et rendu ACES Filmic. Le mouvement utilise accélération/décélération, petites oscillations de caméra, raycasting et collisions AABB ; aucune bibliothèque physique distante n'est nécessaire. Les détails répétitifs du terrain sont instanciés pour réduire les appels de dessin. Les performances réelles dépendent du GPU et du navigateur de l'appareil.

## VESAL — Minuit au Salon 🎄

Le Salon de Noël de Teddy en 3D (Partie 1 : salon témoin, sapin, chat, compte à rebours 2027), dans [`vesal/`](vesal/). [Visiter](https://anthonyservicesgsm.github.io/AnthonyservicesGSM/vesal/) · [Guide](vesal/README.md) · Mode test final : ajouter `?test=1`

## Le Salon des Neiges

Salon de Noël en 3D avec compte à rebours, dans [`salon-des-neiges/`](salon-des-neiges/). [Visiter](https://anthonyservicesgsm.github.io/AnthonyservicesGSM/salon-des-neiges/) · [Guide](salon-des-neiges/LISEZMOI.md)
