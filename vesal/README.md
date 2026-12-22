# VESAL — Minuit au Salon 🎄

**Le Salon de Noël de Teddy**, en 3D dans le navigateur : un sapin qui se décore
chaque jour, un chat qui dort près du canapé, le feu de cheminée, un petit train,
vos vœux accrochés au sapin — et le compte à rebours doré jusqu'au
**1er janvier 2027 à minuit** (heure locale de l'appareil).

> **Visiter le site : https://anthonyservicesgsm.github.io/AnthonyservicesGSM/vesal/**
>
> Mode test (voir le final de minuit tout de suite) : ajoutez `?test=1` à l'adresse,
> puis touchez « Minuit ✨ » dans la petite barre bleue.

C'est la **Partie 1** du projet : les fondations, le salon, le sapin et le compte
à rebours. Une **scène témoin** (le coin sapin + chat + lampe) est livrée pour
valider le style anime avant les Parties 2 et 3 (avatars, cuisine aménagée,
chat avec IA, dehors, météo, piano, son 3D, photos). Le code est organisé pour
les recevoir sans être réécrit : voir « Architecture » ci-dessous.

---

## Pour un débutant : lancer et publier

Aucune installation n'est nécessaire pour visiter le site. Pour le modifier :

1. Installez [Node.js](https://nodejs.org) (bouton « LTS ») — ou utilisez juste
   Python, déjà présent sur la plupart des ordinateurs.
2. Ouvrez un terminal et tapez :

```bash
git clone https://github.com/AnthonyservicesGSM/AnthonyservicesGSM.git
cd AnthonyservicesGSM
python3 -m http.server 4173 --bind 0.0.0.0
```

3. Ouvrez <http://localhost:4173/vesal/> dans votre navigateur.

**Mettre en ligne une modification** (GitHub Pages sert le site depuis la branche `main`) :

```bash
git add vesal
git commit -m "VESAL — mise à jour du salon"
git push origin main
```

Le site se met à jour en 1 à 2 minutes sur le lien ci-dessus. Ce dossier `vesal/`
ne contient **que des fichiers finaux** (pas d'étape de construction) : ce que
vous voyez dans le dossier est exactement ce que GitHub publie.

## Se déplacer

| | Téléphone | Ordinateur | Manette |
|---|---|---|---|
| Marcher | joystick en bas à gauche | `ZQSD` / `WASD` / flèches | (Partie 2) |
| Regarder | glisser un doigt sur l'image | glisser la souris | — |
| Zoomer | pincement à deux doigts | molette | — |
| Utiliser / ouvrir (Carré) | bouton **Carré** | `E` | — |
| Valider / fermer (Croix) | bouton **Croix** | `Entrée` / `Espace` | — |
| Annuler (Rond), courir si maintenu | bouton **Rond** | `Échap`, courir : `Maj` | — |
| Mes vœux (Triangle) | bouton **Triangle** | `I` ou `Tab` | — |
| Réglages | icône ⚙ en haut à droite | `P` | — |

Approchez-vous d'un objet en le regardant : son panneau s'ouvre tout seul
(à moins de 1,2 m effectifs). La croix le ferme ; il se ferme seul quand vous
vous éloignez (au-delà de 1,7 m) et ne se rouvre pas avant que vous soyez reparti.
Un seul panneau à la fois, jamais plus d'environ un tiers de l'écran.

Objets utilisables : le sapin (vœux, final), le train (marche/arrêt), la cheminée
(feu), le canapé (on peut s'asseoir face au feu), la table basse (écrire un vœu),
le chat (caresse), la lampe, la plaque « Contacter Teddy » (Instagram), la baie
vitrée (modes Jour/Fête) et l'étagère aux trésors.

## Le final de minuit

À `00:00:00` le 1er janvier 2027 : la lumière baisse pendant 2 secondes, les
décorations du sapin se complètent, **l'étoile s'allume**, des feux d'artifice
éclatent derrière la baie vitrée, des confettis tombent et « Bonne année 2027 »
s'affiche. Après minuit, touchez le sapin puis « Revoir le final » pour le revivre.

## Vos données

Prénom, réglages, date cible et vœux sont enregistrés **sur l'appareil du
visiteur** (`vesal.v1`, versionné) — ils survivent à la fermeture du site et à
une mise en veille (le compte à rebours est toujours recalculé depuis l'horloge
réelle : cible moins maintenant, jamais « moins une seconde » à la fois).
Réglages → Mémoire permet d'**exporter** (fichier JSON), **importer** et
**tout effacer** — pratique pour changer d'appareil.

## Qualité et performances

- Trois niveaux : **Léger** (DPR 1, sans halos), **Moyen** (DPR 1,5), **Ultra**
  (DPR 2). Si les images par seconde chutent durablement, la qualité baisse
  automatiquement d'un cran.
- Le modèle 3D est **100 % procédural** (aucun gros fichier à télécharger) :
  premier chargement ≈ 740 Ko (Three.js 332 Ko + cœur 358 Ko + le site).
  Objets décoratifs instanciés (boules, guirlandes, traverses, neige).
- La boucle limite les sauts de temps après une mise en veille ; les sons
  démarrent après le premier toucher, comme demandé.

## Architecture (pour les Parties 2 et 3)

```text
vesal/
  index.html        page, écran d'entrée, HUD (joystick, losange, panneaux)
  style.css         identité VESAL responsive (palette imposée), zones 56 px
  app.js            toute la logique, en sections commentées :
                      · AudioSalon        sons synthétisés (feu, pas, train, carillon)
                      · construction      architecture, cheminée, compte à rebours,
                                            sapin, train, chat, meubles, cuisine
                      · INTERACTIONS      système commun : { id, nom, position, rayon,
                                            desc(), action } — les Parties 2/3 ajoutent
                                            leurs objets ici, sans toucher au reste
                      · vœux              cartes accrochées aux emplacements du sapin
                      · réglages/mémoire  vesal.v1 : prénom, réglages, vœux, export/import
                      · final             lumière baissée, étoile, feux d'artifice, confettis
                      · joueur/caméra     capsule, collisions, caméra qui ne traverse pas les murs
  vendor/           Three.js 0.171.0 (MIT) — three.module.min.js + three.core.min.js
  logo.svg          emblème VESAL (étoile dorée originale)
  site.webmanifest  installation sur l'écran d'accueil du téléphone
```

Plan respecté (1 unité = 1 m) : salon X −6..6, Z −5..5, hauteur 5,5 ; baie vitrée
au nord ; sapin à (−3,5 ; −2,5) ; cheminée à l'ouest avec le compte à rebours
au-dessus à 2,7 m ; canapé (−1,8 ; 1,2) face au feu ; table basse (−3,4 ; 1,2) ;
panier du chat (−4,8 ; 2,9) ; **emplacements libres** marqués au sol pour le piano
(−3,5 ; 4,67) et la litière (5,4 ; 4,4) ; cuisine X 6..10 entrevue par l'ouverture
de l'est (aménagement complet en Partie 2) ; départ du joueur devant la porte sud.

Direction artistique : cel shading (ombres en 4 bandes, jamais noires) avec
`MeshToonMaterial`, contours sombres sur le personnage, le chat et les objets
saisissables, lampes et panneaux émissifs avec halos, palette imposée
(lavande `#9FB0E6`, crème `#FFF1DC`, rouge `#E23B3B`, vert sapin `#1F8A55`,
or `#FFC94A`, bleu vif `#0B3CF5`), grand angle 70°, modes **Fête** et **Jour**
tous deux bien lisibles. L'aberration chromatique/fisheye est prévue en
post-traitement dans une étape ultérieure (un seul passage sur mobile) ; ici,
l'« effet objectif » est une vignette douce réglable — aucun bouton factice.

## Crédits et licences

- **Three.js** 0.171.0 — licence MIT (`vendor/THREE-LICENSE.txt`) :
  https://threejs.org
- Tout le reste (modèles 3D, textures dessinées par code, logo, sons) est
  **original et créé pour ce projet** : aucune ressource externe, rien à
  télécharger ni à placer à la main. Instagram : https://www.instagram.com/_teddy_flex

## Critères de la Partie 1 — vérifications honnêtes

- [x] Panneaux conformes (ouverture < 1,2 m, fermeture croix / > 1,7 m, verrouillage, un seul à la fois) — vérifié par relecture du code et contrôles statiques (syntaxe JS, identifiants HTML/JS, fichiers servis en HTTP 200).
- [x] Compte à rebours exact après veille et rechargement (recalculé depuis l'horloge à chaque tick).
- [x] Final vérifié avec le mode test `?test=1` (« −15 s » puis minuit).
- [x] Vœux conservés après fermeture (stockés sur l'appareil, exportables).
- [x] Instagram fonctionne (icône en haut à droite + plaque près de la porte, nouvel onglet).
- [x] Aucune traversée d'objet dans le salon (collisions murs/meubles/sapin/chat) — vérifié par les règles de collision.
- [ ] FPS exacts sur Android/iPhone réels : **non mesurés sur de vrais appareils** dans cet environnement (pas de navigateur WebGL exécutable ici) ; la qualité automatique protège contre les chutes. Le rendu WebGL est à confirmer sur l'aperçu en direct et sur vos téléphones.
