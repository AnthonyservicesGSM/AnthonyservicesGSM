# Pause Musicale 🎧

Une petite expérience mobile immersive, douce et rejouable :
mood interactif, jukebox, 3 mini-jeux sans échec, carte à partager en story
et enveloppe surprise — **sans aucune réponse obligatoire**.

Elle est faite pour une personne réservée qui répond peu :
que des clics, aucun son qui démarre tout seul, et la page dit
partout qu’on peut partir quand on veut.

## Lancer / visiter

Page autonome (HTML + CSS + JS, aucune dépendance à installer) :

```bash
python3 -m http.server 4173 --bind 0.0.0.0
# puis ouvrir http://localhost:4173/pause-musicale/
```

Une fois mergée sur la branche `main` du dépôt, elle est servie par
GitHub Pages à :

`https://anthonyservicesgsm.github.io/AnthonyservicesGSM/pause-musicale/`

Le site principal du dépôt (Coffee Container) n’est pas modifié.

## Ce qu’elle contient

| Partie | Détail |
| --- | --- |
| **Accueil** | Message du jour (change chaque jour), musique du jour, mode express « 20 secondes » |
| **01 · Mood** | 4 moods cliquables qui changent les couleurs de toute la page + recommandation musicale |
| **02 · Jukebox** | Joeboy — *Body & Soul*, Ayra Starr — *Rhythm & Blues*, Oberz ft. FOLA — *Oh No*, FOLA — *waf*. Lecture officielle via YouTube (embeds `youtube-nocookie`, lancés au clic uniquement) + filtres par mood + mini-lecteur |
| **03 · Mini-jeux** | « Ta vibe du jour » (quiz en 3 clics), « Attrape les cœurs » (5 cœurs à taper, sans chrono stressant), « Devine la musique » (indices en emojis, 4 manches, rejouable). Meilleurs scores gardés sur l’appareil de la visiteuse |
| **04 · Carte à partager** | Carte story personnalisable (musique, mood, 3 styles, petit mot) : partage natif, copie du lien, ou téléchargement en PNG 1080×1350 dessiné sur l’appareil |
| **05 · Surprise** | Enveloppe à ouvrir, pluie de cœurs, compteur de cœurs conservé en `localStorage` |

Extras : pluie de cœurs flottants en douceur, mode « calme » qui coupe
les animations (respecte aussi `prefers-reduced-motion`), navigation basse
par sections, accessible au clavier et aux lecteurs d’écran.

## Comment l’envoyer (une seule fois, sans insister)

> Petite page de 20 secondes (ou plus, si tu veux) que je t’ai faite pour tester un truc 😅 Clique si tu veux, écoute de la musique, pas besoin de répondre long : https://anthonyservicesgsm.github.io/AnthonyservicesGSM/pause-musicale/

Ensuite : ne pas relancer avec « tu as vu ? ». Un ❤️ suffit comme réussite.
Si elle répond plus long, c’est elle qui aura choisi d’ouvrir la porte.

## Musiques et droits

Les fichiers audio ne sont **pas** hébergés ici. Chaque musique s’écoute
via son lecteur officiel YouTube :

- Joeboy — *Body & Soul* : https://www.youtube.com/watch?v=pHyvA3hYnV8
- Ayra Starr — *Rhythm & Blues* : https://www.youtube.com/watch?v=liicBNoMs8Y
- Oberz ft. FOLA — *Oh No* : https://www.youtube.com/watch?v=CrqCBehuPKE
- FOLA — *waf* : https://www.youtube.com/watch?v=rqJHT0uwI10

## Vérifier

```bash
node --check pause-musicale/app.js
node tests/pause-musicale.mjs
```
