# SoundTrip 🎬 — Ton voyage en 4 chansons

**Nouvelle stratégie** (remplace entièrement l’ancienne page « Pause Musicale ») :
plus de long scroll, plus de quiz, plus de formulaires. Une expérience
**plein écran, sans défilement**, pensée comme un voyage en 4 mondes musicaux
qui se traverse au doigt, comme une story.

## Le voyage

| Étape | Contenu |
| --- | --- |
| **Entrée** | Écran d’accueil immersif : « 4 chansons. 4 mondes. » → bouton *Commencer le voyage* |
| **Monde 1 · Douceur dorée** | Joeboy — *Body & Soul* : soleil couchant, cœurs dorés qui montent |
| **Monde 2 · Groove nocturne** | Ayra Starr — *Rhythm & Blues* : ville de nuit, égaliseur qui pulse quand la musique joue |
| **Monde 3 · Sourire en coin** | Oberz ft. FOLA — *Oh No* : orbes colorées qui rebondissent |
| **Monde 4 · Rêve éveillé** | FOLA — *waf* : ciel d’étoiles scintillantes |
| **Final 💛** | « Laquelle a fait battre ton cœur ? » → l’utilisatrice choisit sa chanson préférée, reçoit une pluie de cœurs et une **image story 9:16 téléchargeable** (1080×1920, dessinée sur l’appareil) ou partageable |

Navigation : barres façon story en haut (progression synchronisée avec la
musique), flèches ‹ ›, glissement horizontal, clavier (← →, espace = lecture).

## Le lecteur intégré

Le lecteur en bas de l’écran est piloté par l’**API officielle YouTube**
(`iframe_api`) : lecture/pause réelles, barre de progression déplaçable,
temps écoulé/total, boutons précédent/suivant, enchaînement automatique
à la fin d’une chanson (musique → monde suivant → final).
Aucun fichier audio n’est hébergé : les musiques appartiennent à leurs
artistes et passent par les lecteurs officiels.

- Joeboy — *Body & Soul* : https://www.youtube.com/watch?v=pHyvA3hYnV8
- Ayra Starr — *Rhythm & Blues* : https://www.youtube.com/watch?v=liicBNoMs8Y
- Oberz ft. FOLA — *Oh No* : https://www.youtube.com/watch?v=CrqCBehuPKE
- FOLA — *waf* : https://www.youtube.com/watch?v=rqJHT0uwI10

**Rien ne joue tout seul** : la première chanson est simplement préparée
(image de la vidéo), le son démarre au tap sur ▶. Mode « calme » (🌙)
en haut à droite pour couper les animations ; `prefers-reduced-motion`
est respecté.

## Lancer / visiter

```bash
python3 -m http.server 4175 --bind 0.0.0.0   # depuis la racine du dépôt, puis /soundtrip/
```

Une fois mergée sur `main`, GitHub Pages la sert à :
`https://anthonyservicesgsm.github.io/AnthonyservicesGSM/soundtrip/`

L’ancienne adresse `/pause-musicale/` redirige automatiquement ici
— les anciens liens continuent de fonctionner.

## Message à envoyer avec le lien (une seule fois)

> 🎬 Je t’ai créé un petit voyage en musique, 2 minutes, plein écran. Tape « Commencer le voyage », puis ▶ quand tu veux écouter. À la fin, tu gardes ta chanson préférée pour ta story 💛 https://anthonyservicesgsm.github.io/AnthonyservicesGSM/soundtrip/

## Vérifier

```bash
node --check soundtrip/app.js
node tests/soundtrip.mjs
```
