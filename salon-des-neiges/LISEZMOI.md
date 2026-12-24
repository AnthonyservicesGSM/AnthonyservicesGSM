# Le Salon des Neiges

Un salon de Noël en 3D, moderne, blanc et coloré, en style dessin animé : le feu, le sapin qui se décore chaque jour, vos vœux et le compte à rebours jusqu'au 1er janvier 2027.

**Adresse du site : https://anthonyservicesgsm.github.io/AnthonyservicesGSM/salon-des-neiges/**

## Votre avatar

À la première visite : votre prénom, puis Femme ou Homme, le teint, les cheveux, le haut, le short, les chaussures, ou la combinaison grand froid. Faites glisser l'avatar pour le tourner. Aux visites suivantes, « Continuer » vous ramène directement au salon. Pour changer de tenue plus tard : Réglages, Tenue.

## Se déplacer

| | Téléphone | Ordinateur | Manette |
|---|---|---|---|
| Marcher | rond en bas à gauche | ZQSD, WASD ou flèches | stick gauche |
| Regarder | glisser le doigt | glisser la souris | stick droit |
| Utiliser (Carré) | Carré | E | Carré / X |
| Valider, fermer (Croix) | Croix | Espace | Croix / A |
| Annuler (Rond), courir si maintenu | Rond | Échap, Maj pour courir | Rond / B |
| Mes vœux (Triangle) | Triangle | I | Triangle / Y |

Approchez-vous d'un objet : un message d'une ligne apparaît en haut, pendant 3 secondes. Il part aussi avec la croix, ou quand vous vous éloignez. Les actions possibles restent écrites dans les boutons (téléphone) ou en bas de l'écran (ordinateur). Réglages, Image, « Masquer les messages d'aide » enlève ces messages ; les confirmations restent.

## Le chat

Un chat blanc vit dans le salon. À moins d'un mètre et demi, une bulle s'ouvre au-dessus de sa tête : donnez-lui un nom, écrivez-lui, ou caressez-le (Triangle). Le nom (20 caractères) et le message (300) ont chacun leur champ, un seul s'affiche à la fois ; le crayon passe au nom, à tout moment. Lui donner un nom n'est pas obligatoire. Pendant qu'on écrit, les touches du jeu sont coupées et le chat attend. Il retient ce que vous lui confiez (« souviens-toi que… », « j'aime… »). La liste se lit et s'efface dans Réglages, Mémoire.

Vous pouvez lui demander : « emmène-moi à la cuisine », « viens », « va dormir », « allume le feu », « éteins le feu », « arrête le train », « combien de temps il reste ? », « mets de la musique », « fais tomber la neige », « je veux du soleil ». Seul, il dort, s'étire, se lave, joue avec une boule, regarde par la baie, vous suit, miaule ou s'allonge près du feu, sans jamais refaire deux fois la même chose de suite. Ses gamelles sont dans la cuisine, au pied du mur de gauche en entrant : à vous de les remplir.

### Son intelligence artificielle

Le site envoie le message au programme Cloudflare (`serveur/worker.js`), qui interroge Gemini. La clé reste chez Cloudflare, dans le secret `CLE_API_IA` : elle n'est ni dans le site, ni dans ce dépôt. Le site ne connaît que l'adresse du programme, écrite dans `source/src/cat/ai.ts`. Si l'IA ne répond pas, le chat utilise ses phrases prêtes et obéit quand même.

Pour savoir pourquoi l'IA se tait : ouvrir le site avec `?test=1`, puis « Tester l'IA ». Le panneau montre le code HTTP, la `source`, la `raison`, et le détail donné par Google (Worker version 2 ou plus ; la version 3 ajoute la musique et la météo).

Le message, le nom du chat, ses souvenirs et les six dernières phrases partent chez Google : la bulle prévient de ne rien écrire de privé. `serveur/worker.js` est une copie de référence : la modifier ici ne change rien en ligne, il faut la recoller dans Cloudflare.

## La cuisine

Elle est à droite du salon, derrière le cadre bleu. Carré ouvre ou utilise, Croix prend ou pose, Triangle passe à l'objet suivant. On ne tient qu'un objet à la fois : son nom s'affiche en haut à gauche, avec « Ranger » pour le remettre à sa place.

- Placard à tasses (à droite du distributeur) : trois tasses. Placard à douceurs (à gauche) : chocolat, sucre, guimauves. Réfrigérateur : lait, carottes. Placard du bas, au bout du plan de travail : croquettes. Tiroirs : boutons, écharpe, chapeau.
- Chocolat chaud : posez une tasse sous le distributeur, versez le chocolat et le lait (sucre et guimauves si vous voulez), appuyez sur le bouton, attendez 8 secondes, reprenez la tasse et buvez. Il y a quatre gorgées.
- Croquettes : prenez le paquet, puis versez-le dans la gamelle du chat.
- On peut poser ses affaires sur l'îlot ou à côté du distributeur. Tout revient à sa place quand on recharge la page.

## Le piano et vos musiques

Approchez-vous du piano, puis Carré : 88 touches, au doigt, à la souris ou au clavier (la rangée Q S D F joue les blanches, celle du dessus les noires). « − » et « + » changent d'octave, « Pédale » laisse les notes résonner (Espace sur ordinateur), la croix pour se lever.

Le bouton note, en haut, ouvre « Mes musiques ». « Ajouter des musiques » prend des fichiers audio de l'appareil. Ils restent dans le navigateur de cet appareil et ne sont jamais envoyés. Le site ne contient aucun morceau. Si la mémoire est pleine, le morceau se lit quand même, le temps de la visite.

## Le bonhomme de neige

Dehors, quand il y a assez de neige, touchez **Boule**, puis marchez : la boule roule et grossit. L'anneau au sol est rouge tant qu'elle ne peut pas être posée, bleu quand la place est bonne. Posez la base, empilez le ventre puis la tête.

Pour le décorer : la carotte est dans le frigo, les boutons, l'écharpe et le chapeau dans les tiroirs de la cuisine, et deux branches (les bras) sont au sol tout près. Il est gardé sur votre appareil, il rapetisse au dégel et reprend sa taille quand la neige revient. **Défaire** l'enlève après confirmation.

## Traces et dessin

Vos pas, ceux du chat et la boule laissent des traces dans la neige et le sable : elles s'effacent en 6 secondes. Près du carré de sable ou du carré de neige (quatre piquets de couleur), touchez **Dessin** : la vue passe au-dessus et le doigt creuse. Le premier bouton change l'épaisseur, **Gomme** rebouche, **Effacer** vide le carré, **Garder** enregistre. Les dessins restent sur votre appareil.

## Les photos

Touchez l'appareil photo, à droite. Un doigt tourne autour du personnage, deux doigts zooment et déplacent le cadre (à l'ordinateur : molette, et Maj pour déplacer). Choisissez un filtre (**Anime net**, **Fête**, **Neige**), une pose, et le format **9:16** ou **16:9**. Le bouton rose prend la photo, sans aucun bouton dessus ; ensuite **Partager** ou **Télécharger**. Taille : 1920 × 1080, ou 3840 × 2160 (**4K**) si l'appareil est assez puissant. Les photos ne sont envoyées nulle part sans vous.

## L'arrivée, l'installation et le hors-ligne

À l'entrée, la maison se dessine en points de lumière pendant 3 secondes ; **Passer** saute ce moment.

Pour installer le salon comme une application : réglages (roue dentée) > **Image** > **Installer l'application**. Sur iPhone : bouton Partager, puis « Sur l'écran d'accueil ». Après une première visite complète, le salon s'ouvre aussi sans internet (sauf l'IA du chat, qui répond alors avec ses phrases toutes prêtes).

La qualité (**Léger**, **Moyen**, **Ultra**) se choisit toute seule ; si le téléphone peine, la netteté baisse d'abord, puis le niveau.

## Voir le final sans attendre minuit

Ajoutez `?test=1` à la fin de l'adresse :
https://anthonyservicesgsm.github.io/AnthonyservicesGSM/salon-des-neiges/?test=1

Un petit panneau apparaît. « −15 s » vous place 15 secondes avant minuit ; « Midi » et « Soir » changent la lumière dehors ; « Vraie heure » revient à la normale ; Prendre, Poser, Boire et Caresser montrent les gestes de l'avatar. Les vœux écrits pendant le test sont conservés.

## Le jour et la nuit

Dehors, il fait jour de 7 h à 18 h environ et nuit le reste du temps, selon l'heure de l'appareil. La pièce reste claire dans les deux cas.

Trop large pour vous ? Réglages, Image, décochez « Vue grand-angle ».

## Où sont gardés les vœux

Dans le navigateur de chaque visiteur, sur son propre appareil. Personne d'autre ne les voit, vous non plus. Pour les déplacer vers un autre appareil : Réglages, Mémoire, Exporter, puis Importer sur l'autre appareil.

## Modifier le site (débutant)

1. Installez [Node.js](https://nodejs.org) version 22.18 ou plus récente, et [Git](https://git-scm.com).
2. Ouvrez un terminal et copiez ces lignes :

   ```bash
   git clone https://github.com/AnthonyservicesGSM/AnthonyservicesGSM.git
   cd AnthonyservicesGSM/salon-des-neiges/source
   npm install
   npm run dev
   ```

3. Ouvrez http://localhost:5173 : la page se met à jour quand vous modifiez un fichier de `src/`.

## Publier une modification

GitHub Pages publie directement ce qui est sur la branche `main`. Il faut donc construire le site avant de l'envoyer :

```bash
npm test
npm run build
cd ../..
git add salon-des-neiges
git commit -m "Mise à jour du salon"
git push
```

Le site change une à deux minutes plus tard. Si l'ancienne version reste affichée, rechargez la page.

## Les fichiers

```text
salon-des-neiges/
  index.html, app/         le site construit (ne pas modifier à la main)
  media/                   objets 3D, avatars, lumière
  serveur/worker.js        copie du programme Cloudflare du chat (sans la clé)
  CREDITS.md               liste des ressources et licences
  source/
    src/main.ts            démarrage
    src/salon.ts           assemble tout, règles du salon et final
    src/world/             monde : plan, maison, feu, baie, compte à rebours, décor
    src/kitchen/           cuisine : règles et recette, provisions, portes et distributeur
    src/cat/               chat : journée, chemins, mémoire, phrases, affaires
    src/player/            avatars, garde-robe, joueur et caméra
    src/tree/              sapin, train, feux d'artifice
    src/core/              horloge, vœux, mémoire, commandes, collisions, qualité, sons
    src/ui/                messages, bulle du chat, réglages, mode test
    src/styles/main.css    apparence
    tests/                 vérifications automatiques
    tools/                 fabrication des fichiers de media/
    docs/plan.svg          plan vu de dessus
```

Pour déplacer un meuble, tout part de `src/world/layout.ts` : les collisions et les panneaux suivent. L'objet 3D et la lumière, eux, sont déjà calculés dans `media/`. Il faut les refaire avec `npm run assets:house` (environ 5 minutes ; ajoutez `-- --fast` pour un aperçu). Les meubles sont dessinés dans `tools/furniture.ts`, les couleurs aussi.

## Pour la suite

- Nouvel objet utilisable : un appel à `near.add({ id, name, distance, target, panel })` dans `src/salon.ts`.
- Vêtements et coiffures : la liste est dans `src/player/wardrobe.ts`, leur fabrication dans `tools/build-avatars.ts` (`npm run assets:avatars`, environ une minute ; image des tenues : `docs/personnages.jpg`).
- Faire faire un geste à l'avatar : `this.player.gesture('pick' | 'put' | 'drink' | 'stroke')` dans `src/salon.ts`.
- Le chat est modelé dans `tools/build-cat.ts` (`npm run assets:cat`, deux secondes).
- Emplacements déjà réservés dans `src/world/layout.ts` : piano et banc.
