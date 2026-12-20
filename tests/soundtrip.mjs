import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "soundtrip", "index.html"), "utf8");
const css = readFileSync(join(root, "soundtrip", "style.css"), "utf8");
const js = readFileSync(join(root, "soundtrip", "app.js"), "utf8");
const oldHtml = readFileSync(join(root, "pause-musicale", "index.html"), "utf8");

// Nouvelle stratégie : écran d'entrée + voyage plein écran sans scroll
assert.ok(html.includes('id="entry"'), "écran d'entrée manquant");
assert.ok(html.includes('id="start-btn"'), "bouton Commencer manquant");
assert.ok(css.includes("100dvh") && css.includes("overflow: hidden"), "plein écran sans scroll manquant dans le CSS");

// 5 barres façon story : 4 chansons + le final
for (let i = 0; i <= 4; i++) {
  assert.ok(html.includes(`data-goto="${i}"`), `barre story ${i} manquante`);
}

// Les 4 musiques officielles demandées (IDs dans le JS ; le HTML porte le lien du 1er titre par défaut)
for (const videoId of ["pHyvA3hYnV8", "liicBNoMs8Y", "CrqCBehuPKE", "rqJHT0uwI10"]) {
  assert.ok(js.includes(videoId), `vidéo officielle ${videoId} absente du JS`);
}
assert.ok(html.includes("watch?v=pHyvA3hYnV8"), "lien YouTube par défaut (1er titre) absent du HTML");
assert.ok(js.includes("Joeboy") && js.includes("Ayra Starr"), "artistes manquants dans le JS");
assert.ok(js.includes("Oberz ft. FOLA") && js.includes("FOLA"), "Oberz ft. FOLA manquant dans le JS");
assert.ok(html.includes("Joeboy"), "artiste du premier monde absent du HTML initial");

// Lecteur intégré piloté par l'API YouTube officielle
assert.ok(js.includes("youtube.com/iframe_api"), "API YouTube manquante");
assert.ok(js.includes("cueVideoById") && js.includes("loadVideoById"), "chargement de vidéo manquant");
assert.ok(js.includes("seekTo"), "barre de progression pilotable manquante");
assert.ok(html.includes('id="seek"') && html.includes('id="play-btn"'), "contrôles du lecteur manquants");

// Rien ne démarre tout seul
assert.ok(!html.includes("autoplay"), "autoplay interdit dans le HTML initial");
assert.ok(!js.includes("autoplay=1"), "autoplay interdit dans le JS");

// L'ancienne stratégie a disparu de SoundTrip
for (const oldThing of ["Ta vibe du jour", "Attrape les cœurs", "Devine la musique", "jukebox"]) {
  assert.ok(!html.toLowerCase().includes(oldThing.toLowerCase()), `ancienne stratégie encore présente : ${oldThing}`);
}

// Final story 9:16 téléchargeable
assert.ok(html.includes('id="fav-download"'), "bouton image story manquant");
assert.ok(js.includes("1080") && js.includes("1920"), "image story 1080×1920 manquante");

// L'ancienne adresse redirige vers SoundTrip
assert.ok(oldHtml.includes("../soundtrip/"), "redirection pause-musicale → soundtrip manquante");
assert.ok(oldHtml.includes("http-equiv=\"refresh\""), "meta-refresh de redirection manquant");

// Accessibilité du mode calme
assert.ok(css.includes("prefers-reduced-motion"), "respect de prefers-reduced-motion manquant");
assert.ok(js.includes("soundtrip.calm"), "mode calme persistant manquant");

console.log("soundtrip smoke test: OK");
