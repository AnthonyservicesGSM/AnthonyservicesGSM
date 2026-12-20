import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "pause-musicale", "index.html"), "utf8");
const css = readFileSync(join(root, "pause-musicale", "style.css"), "utf8");
const js = readFileSync(join(root, "pause-musicale", "app.js"), "utf8");

// Les 5 sections du voyage + navigation basse
for (const id of ["accueil", "mood", "musique", "jeux", "carte", "surprise"]) {
  assert.ok(html.includes(`id="${id}"`), `section #${id} absente`);
}

// Les 4 musiques officielles demandées (liens YouTube officiels embarqués/externes)
for (const videoId of ["pHyvA3hYnV8", "liicBNoMs8Y", "CrqCBehuPKE", "rqJHT0uwI10"]) {
  assert.ok(html.includes(videoId), `vidéo officielle ${videoId} absente du HTML`);
  assert.ok(js.includes(videoId), `vidéo officielle ${videoId} absente du JS`);
}
assert.ok(html.includes("Body &amp; Soul") && html.includes("Joeboy"), "Joeboy — Body & Soul manquant");
assert.ok(html.includes("Rhythm &amp; Blues") && html.includes("Ayra Starr"), "Ayra Starr — Rhythm & Blues manquant");
assert.ok(html.includes("Oh No") && html.includes("Oberz ft. FOLA"), "Oberz ft. FOLA — Oh No manquant");
assert.ok(html.includes("waf") && html.includes("FOLA"), "FOLA — waf manquant");

// Aucun son ne démarre tout seul dans le HTML livré (l'autoplay n'existe que dans le JS, au clic)
assert.ok(!html.includes("autoplay"), "autoplay interdit dans le HTML initial");

// La promesse « zéro réponse obligatoire » fait partie de l'expérience
assert.ok(html.includes("0 réponse obligatoire"), "mention « 0 réponse obligatoire » manquante");

// Les 3 mini-jeux, la carte à partager et l'enveloppe sont présents
for (const marker of ["Ta vibe du jour", "Attrape les cœurs", "Devine la musique", "Ta carte à partager", "enveloppe"]) {
  assert.ok(html.includes(marker), `élément « ${marker} » manquant`);
}

// JS charge les vidéos seulement via le lecteur au clic + persistances locales douces
assert.ok(js.includes("youtube-nocookie.com/embed/"), "lecteur officiel manquant du JS");
assert.ok(js.includes("pauseMusicale.hearts"), "compteur de cœurs local manquant");
assert.ok(js.includes("pauseMusicale.calm"), "mode calme persistant manquant");

// Accessibilité : le CSS prévoit le retour aux animations calmes
assert.ok(css.includes("prefers-reduced-motion"), "respect de prefers-reduced-motion manquant");
assert.ok(css.includes(":focus-visible"), "état :focus-visible manquant");

console.log("pause-musicale smoke test: OK");
