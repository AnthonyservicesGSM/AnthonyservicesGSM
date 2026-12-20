"use strict";
/* ─────────────────────────────────────────────────────────────
   Pause Musicale — app.js
   Aucun son ne démarre tout seul. Que des clics, des jeux
   sans échec, et des cœurs qui se gardent sur l’appareil.
   ───────────────────────────────────────────────────────────── */

/* ---------- Données ---------- */
const TRACKS = {
  "body-soul": {
    title: "Body & Soul", artist: "Joeboy", video: "pHyvA3hYnV8", mood: "douce",
    emoji: "💛", clue: "💛 🫀 ✨",
    hint: "Indice : une voix douce qui promet de rester là, dans les bons comme les mauvais jours.",
  },
  "rhythm-blues": {
    title: "Rhythm & Blues", artist: "Ayra Starr", video: "liicBNoMs8Y", mood: "groove",
    emoji: "🎸", clue: "🎸 💃 🌙",
    hint: "Indice : du groove élégant, écrit pour danser doucement, la nuit.",
  },
  "oh-no": {
    title: "Oh No", artist: "Oberz ft. FOLA", video: "CrqCBehuPKE", mood: "chill",
    emoji: "😅", clue: "🪖 😅 💛",
    hint: "Indice : quelqu’un qui a couru partout comme un soldat, puis qui dit enfin « oh no » en s’ouvrant.",
  },
  "waf": {
    title: "waf", artist: "FOLA", video: "rqJHT0uwI10", mood: "reveuse",
    emoji: "✨", clue: "✨ 🎧 🌌",
    hint: "Indice : trois petites lettres minuscules, et une ambiance qui part dans les étoiles.",
  },
};
const TRACK_ORDER = Object.keys(TRACKS);

const MOODS = {
  douce: {
    label: "Douce", emoji: "🌙", song: "body-soul",
    title: "Mode douceur activé",
    text: "Parfait pour une pause tout en douceur, comme un câlin en musique.",
  },
  groove: {
    label: "Groove", emoji: "🎸", song: "rhythm-blues",
    title: "Mode groove activé",
    text: "Le corps bouge tout seul, la tête suit le rythme. Danse douce autorisée.",
  },
  chill: {
    label: "Chill", emoji: "😌", song: "oh-no",
    title: "Mode chill activé",
    text: "Petit sourire en coin, épaules détendues. Le « oh no » devient un « ah, ça va mieux ».",
  },
  reveuse: {
    label: "Rêveuse", emoji: "✨", song: "waf",
    title: "Mode rêveuse activé",
    text: "La tête dans les étoiles, le casque sur les oreilles. Bienvenue dans l’ambiance waf.",
  },
};

const DAILY_PHRASES = [
  "Aujourd’hui, ta pause c’est : une musique, un petit sourire, zéro obligation.",
  "Aujourd’hui, rien à prouver. Juste une musique et quelques secondes pour toi.",
  "Aujourd’hui, ton seul objectif : un petit moment qui fait du bien, à ton rythme.",
  "Aujourd’hui, la pause est ouverte — 20 secondes ou 20 minutes, c’est toi qui décides.",
  "Aujourd’hui, clique, écoute, souris… et repars quand tu veux. Porte toujours ouverte.",
  "Aujourd’hui, une musique peut changer un mood. La tienne t’attend juste en dessous.",
  "Aujourd’hui, pas de réponse à écrire. Juste des clics et des cœurs.",
];

const QUICK_PHRASES = [
  "20 secondes, promis. Une phrase douce, une musique, et c’est fini. 💛",
  "Respiration rapide, musique douce : voilà ta pause express.",
  "Pas le temps de rêver longtemps ? Cette pause-là prend 20 secondes.",
  "Un petit éclair de musique, juste pour changer d’air. ⚡🎧",
  "Voici de quoi sourire entre deux choses. Rien à répondre, promis.",
];

const VIBE_QUESTIONS = [
  {
    text: "Ton matin ressemble plutôt à…",
    options: [
      { label: "🌅 Un réveil tout doux", vibe: "douce" },
      { label: "🎧 Musique dès les premières minutes", vibe: "groove" },
      { label: "🌀 Encore en mode nuit, on verra", vibe: "reveuse" },
    ],
  },
  {
    text: "Ton énergie là, maintenant…",
    options: [
      { label: "😌 Calme et tranquille", vibe: "chill" },
      { label: "⚡ Prête à danser un peu", vibe: "groove" },
      { label: "🌙 Cocooning, plaid mental activé", vibe: "douce" },
    ],
  },
  {
    text: "Pour finir, ton objet indispensable…",
    options: [
      { label: "🎧 Le casque, toujours", vibe: "reveuse" },
      { label: "✨ Un petit détail qui fait sourire", vibe: "chill" },
      { label: "💛 Quelque chose de doux", vibe: "douce" },
    ],
  },
];

const VIBE_RESULTS = {
  douce: {
    emoji: "🌙", title: "Vibe douceur",
    text: "Aujourd’hui, ton monde tourne au ralenti, en musique douce. Annule tout le reste, la pause passe en premier.",
    song: "body-soul",
  },
  groove: {
    emoji: "🎸", title: "Vibe groove",
    text: "Aujourd’hui, ça bouge dans ta tête comme sur une piste. Élégante, rythmée, impossible de rester immobile.",
    song: "rhythm-blues",
  },
  chill: {
    emoji: "😌", title: "Vibe chill",
    text: "Aujourd’hui, mode sourire en coin. Rien ne te presse, tout peut attendre cinq minutes de plus.",
    song: "oh-no",
  },
  reveuse: {
    emoji: "✨", title: "Vibe rêveuse",
    text: "Aujourd’hui, tu flottes un peu au-dessus du monde, casque sur les oreilles, étoiles dans les yeux.",
    song: "waf",
  },
};

const CARD_STYLES = {
  sunset: ["#2b1032", "#93305c", "#ff9a3d"],
  nuit: ["#07182e", "#1d3a6e", "#7c3aed"],
  oasis: ["#07231c", "#14532d", "#0d9488"],
};

/* ---------- Utilitaires ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* mode privé : tant pis */ }
  },
};

let calmMode = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  || store.get("pauseMusicale.calm", false);
const smooth = () => (calmMode ? "auto" : "smooth");
function scrollToEl(el) {
  if (el) el.scrollIntoView({ behavior: smooth(), block: "center" });
}

let toastTimer = null;
function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------- Cœurs (compteur local) ---------- */
let heartTotal = store.get("pauseMusicale.hearts", 0);
function renderHearts() {
  $$("[data-heart-count]").forEach((el) => { el.textContent = String(heartTotal); });
}
function addHearts(n = 1) {
  heartTotal += n;
  store.set("pauseMusicale.hearts", heartTotal);
  renderHearts();
}

/* ---------- Canvas : cœurs flottants + explosions ---------- */
const canvas = $("#fx-canvas");
const ctx = canvas.getContext("2d");
let W = 0, H = 0;
function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  canvas.style.width = W + "px"; canvas.style.height = H + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

function drawHeart(x, y, size, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(size / 16, size / 16);
  ctx.beginPath();
  ctx.moveTo(0, 5);
  ctx.bezierCurveTo(0, 1, -8, -1, -8, 3);
  ctx.bezierCurveTo(-8, 7, -3, 10, 0, 14);
  ctx.bezierCurveTo(3, 10, 8, 7, 8, 3);
  ctx.bezierCurveTo(8, -1, 0, 1, 0, 5);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

const floaters = Array.from({ length: 22 }, () => ({
  x: Math.random(), y: Math.random(),
  size: 8 + Math.random() * 13,
  speed: 0.00025 + Math.random() * 0.0005,
  drift: Math.random() * Math.PI * 2,
  alpha: 0.1 + Math.random() * 0.2,
}));
const bursts = [];
const BURST_COLORS = ["#ff6b9d", "#ffb347", "#c084fc", "#22d3ee", "#34d399"];

function burst(clientX, clientY, count = 16) {
  if (calmMode) return;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.2 + Math.random() * 3.2;
    bursts.push({
      x: clientX, y: clientY,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 1.4,
      size: 7 + Math.random() * 11,
      color: BURST_COLORS[Math.floor(Math.random() * BURST_COLORS.length)],
      life: 1, decay: 0.008 + Math.random() * 0.012,
      rot: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 0.12,
    });
  }
}

let lastFrame = performance.now();
function fxLoop(now) {
  requestAnimationFrame(fxLoop);
  if (calmMode || document.hidden) { lastFrame = now; return; }
  const dt = Math.min(now - lastFrame, 50);
  lastFrame = now;
  ctx.clearRect(0, 0, W, H);

  for (const p of floaters) {
    p.y -= p.speed * dt;
    p.drift += 0.0012 * dt;
    if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
    const x = p.x * W + Math.sin(p.drift) * 14;
    drawHeart(x, p.y * H, p.size, "#ff8fb3", p.alpha);
  }

  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.x += b.vx * dt * 0.06;
    b.y += b.vy * dt * 0.06;
    b.vy += 0.045 * dt * 0.06 * 3;
    b.rot += b.vr;
    b.life -= b.decay * dt / 16;
    if (b.life <= 0) { bursts.splice(i, 1); continue; }
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    ctx.translate(-b.x, -b.y);
    drawHeart(b.x, b.y, b.size, b.color, Math.max(b.life, 0));
    ctx.restore();
  }
}
requestAnimationFrame(fxLoop);

/* Explosion de cœurs à partir d’un élément */
function burstFrom(el, count = 16) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  burst(r.left + r.width / 2, r.top + r.height / 2, count);
}

/* ---------- Mode calme ---------- */
const motionBtn = $("#motion-toggle");
function applyCalm() {
  document.body.classList.toggle("calm", calmMode);
  motionBtn.setAttribute("aria-pressed", String(calmMode));
}
motionBtn.addEventListener("click", () => {
  calmMode = !calmMode;
  store.set("pauseMusicale.calm", calmMode);
  applyCalm();
  toast(calmMode ? "Mode calme activé 🌙" : "Les cœurs reviennent flotter 💛");
});
applyCalm();

/* ---------- Message & musique du jour ---------- */
const dayIndex = Math.floor(Date.now() / 86400000);
const dailySongId = TRACK_ORDER[dayIndex % TRACK_ORDER.length];
$("#daily-message").textContent = DAILY_PHRASES[dayIndex % DAILY_PHRASES.length];
$("#daily-song").textContent = `${TRACKS[dailySongId].title} — ${TRACKS[dailySongId].artist}`;
$("#daily-listen").addEventListener("click", () => loadTrack(dailySongId, true));

/* ---------- Lecteur (YouTube officiel, lancé seulement au clic) ---------- */
const playerEl = $("#player");
const playerFrame = $("#player-frame");
const playerPlaceholder = $("#player-placeholder");
const closePlayerBtn = $("#close-player");
const miniplayer = $("#miniplayer");
let currentTrackId = null;

function loadTrack(id, scroll = false) {
  const track = TRACKS[id];
  if (!track) return;
  currentTrackId = id;

  playerFrame.innerHTML = "";
  const iframe = document.createElement("iframe");
  iframe.src = `https://www.youtube-nocookie.com/embed/${track.video}?autoplay=1&rel=0`;
  iframe.title = `${track.title} — ${track.artist} (lecteur YouTube officiel)`;
  iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
  iframe.allowFullscreen = true;
  iframe.loading = "lazy";
  playerFrame.appendChild(iframe);

  playerPlaceholder.hidden = true;
  playerFrame.hidden = false;
  closePlayerBtn.hidden = false;
  playerEl.classList.add("is-playing");
  $("#now-title").textContent = `${track.title} — ${track.artist}`;
  $("#now-artist").textContent = "Bonne écoute 🎧 Tu peux fermer le lecteur quand tu veux.";

  $$(".track-card").forEach((card) => {
    card.classList.toggle("is-active", card.dataset.track === id);
  });

  $("#mini-title").textContent = track.title;
  $("#mini-artist").textContent = track.artist;
  miniplayer.hidden = false;

  if (scroll) scrollToEl(playerEl);
}

function closeTrack() {
  currentTrackId = null;
  playerFrame.innerHTML = "";
  playerFrame.hidden = true;
  playerPlaceholder.hidden = false;
  closePlayerBtn.hidden = true;
  playerEl.classList.remove("is-playing");
  $("#now-title").textContent = "Aucune musique pour l’instant";
  $("#now-artist").textContent = "Choisis une musique ci-dessous pour commencer 🎧";
  $$(".track-card").forEach((card) => card.classList.remove("is-active"));
  miniplayer.hidden = true;
}
closePlayerBtn.addEventListener("click", closeTrack);
$("#mini-close").addEventListener("click", closeTrack);
$("#mini-open").addEventListener("click", () => scrollToEl(playerEl));

document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-play]");
  if (btn) loadTrack(btn.dataset.play, true);
});

/* Filtres du jukebox */
$$(".filter-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    $$(".filter-chip").forEach((c) => {
      c.classList.toggle("is-active", c === chip);
      c.setAttribute("aria-pressed", String(c === chip));
    });
    const f = chip.dataset.filter;
    $$(".track-card").forEach((card) => {
      card.hidden = !(f === "toutes" || card.dataset.mood === f);
    });
  });
});

/* ---------- Mood ---------- */
function trackLabel(id) {
  return `${TRACKS[id].title} — ${TRACKS[id].artist}`;
}

function applyMood(moodId, { announce = true } = {}) {
  const mood = MOODS[moodId];
  if (!mood) return;
  document.documentElement.dataset.theme = moodId;
  store.set("pauseMusicale.mood", moodId);

  $$(".mood-card").forEach((card) => {
    const active = card.dataset.mood === moodId;
    card.classList.toggle("is-active", active);
    card.setAttribute("aria-pressed", String(active));
  });

  $("#mood-result-emoji").textContent = mood.emoji;
  $("#mood-result-title").textContent = mood.title;
  $("#mood-result-text").textContent = mood.text;
  $("#mood-song").textContent = trackLabel(mood.song);
  $("#mood-listen").dataset.play = mood.song;

  $$(".track-card").forEach((card) => {
    card.classList.toggle("is-recommended", card.dataset.track === mood.song);
  });

  const moodSelect = $("#card-mood");
  if (moodSelect.value !== moodId) moodSelect.value = moodId;
  updateShareCard();
  if (announce) toast(`${mood.emoji} Mood ${mood.label} activé`);
}

$$(".mood-card").forEach((card) => {
  card.addEventListener("click", () => {
    applyMood(card.dataset.mood);
    burstFrom(card, 14);
    addHearts(1);
  });
});
applyMood(store.get("pauseMusicale.mood", "douce"), { announce: false });

/* ---------- Jeu A : Ta vibe du jour ---------- */
let vibeStep = 0;
let vibeScores = {};
const vibeBest = store.get("pauseMusicale.vibeBest", null);

function renderVibeBest() {
  const el = $("#vibe-best");
  if (vibeBest && VIBE_RESULTS[vibeBest]) {
    el.hidden = false;
    el.textContent = `Dernière vibe : ${VIBE_RESULTS[vibeBest].emoji}`;
    el.title = VIBE_RESULTS[vibeBest].title;
  }
}

function renderVibeStep() {
  const q = VIBE_QUESTIONS[vibeStep];
  $("#vibe-question").textContent = q.text;
  const box = $("#vibe-options");
  box.innerHTML = "";
  q.options.forEach((opt) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = opt.label;
    b.addEventListener("click", () => {
      vibeScores[opt.vibe] = (vibeScores[opt.vibe] || 0) + 1;
      vibeStep += 1;
      if (vibeStep < VIBE_QUESTIONS.length) renderVibeStep();
      else finishVibe();
    });
    box.appendChild(b);
  });
}

function finishVibe() {
  let best = "douce", bestScore = -1;
  for (const key of Object.keys(VIBE_RESULTS)) {
    const s = vibeScores[key] || 0;
    if (s > bestScore) { bestScore = s; best = key; }
  }
  const r = VIBE_RESULTS[best];
  store.set("pauseMusicale.vibeBest", best);
  renderVibeBest();
  $("#vibe-box").hidden = true;
  const res = $("#vibe-result");
  res.hidden = false;
  $("#vibe-result-emoji").textContent = r.emoji;
  $("#vibe-result-title").textContent = r.title;
  $("#vibe-result-text").textContent = r.text;
  $("#vibe-result-song").textContent = trackLabel(r.song);
  $("#vibe-listen").dataset.play = r.song;
  burstFrom(res, 18);
  addHearts(1);
}

$("#vibe-restart").addEventListener("click", () => {
  vibeStep = 0;
  vibeScores = {};
  $("#vibe-result").hidden = true;
  $("#vibe-box").hidden = false;
  renderVibeStep();
});
renderVibeStep();
renderVibeBest();

/* ---------- Jeu B : Attrape les cœurs ---------- */
const catchArea = $("#catch-area");
const catchDots = $$("#catch-dots span");
const catchMsg = $("#catch-msg");
const catchStartBtn = $("#catch-start");
let catchCount = 0;
let catchStartTime = 0;
let catchRunning = false;

function renderCatchBest() {
  const best = store.get("pauseMusicale.catchBest", null);
  const el = $("#catch-best");
  if (best !== null) {
    el.hidden = false;
    el.textContent = `Ton temps le plus doux : ${best.toFixed(1)} s`;
  }
}
renderCatchBest();

function spawnHeart() {
  const placeholder = $("#catch-placeholder");
  if (placeholder) placeholder.remove();
  catchArea.querySelectorAll(".catch-heart").forEach((h) => h.remove());

  const heart = document.createElement("button");
  heart.type = "button";
  heart.className = "catch-heart";
  heart.textContent = "❤️";
  heart.setAttribute("aria-label", "Attraper le cœur");

  const maxX = Math.max(catchArea.clientWidth - 66, 10);
  const maxY = Math.max(catchArea.clientHeight - 66, 10);
  heart.style.left = `${4 + Math.random() * maxX}px`;
  heart.style.top = `${4 + Math.random() * maxY}px`;

  heart.addEventListener("click", (e) => {
    burst(e.clientX, e.clientY, 12);
    addHearts(1);
    heart.remove();
    catchCount += 1;
    catchDots.forEach((d, i) => d.classList.toggle("filled", i < catchCount));
    if (catchCount >= 5) finishCatch();
    else setTimeout(spawnHeart, 220);
  });
  catchArea.appendChild(heart);
}

function finishCatch() {
  catchRunning = false;
  const seconds = (performance.now() - catchStartTime) / 1000;
  const prevBest = store.get("pauseMusicale.catchBest", null);
  if (prevBest === null || seconds < prevBest) {
    store.set("pauseMusicale.catchBest", seconds);
    renderCatchBest();
  }
  catchMsg.textContent = `Bravo 🎉 5 cœurs attrapés en ${seconds.toFixed(1)} s. Aucun stress, que des cœurs.`;
  catchStartBtn.textContent = "↺ Rejouer";
  toast("Tous les cœurs sont à toi ❤️");
}

catchStartBtn.addEventListener("click", () => {
  if (catchRunning) return;
  catchRunning = true;
  catchCount = 0;
  catchStartTime = performance.now();
  catchDots.forEach((d) => d.classList.remove("filled"));
  catchMsg.textContent = "";
  catchStartBtn.textContent = "En cours…";
  catchArea.querySelectorAll(".catch-heart").forEach((h) => h.remove());
  spawnHeart();
});

/* ---------- Jeu C : Devine la musique ---------- */
let blindOrder = [];
let blindIndex = 0;
let blindScore = 0;
let blindAttempts = 0;

function renderBlindBest() {
  const best = store.get("pauseMusicale.blindBest", null);
  const el = $("#blind-best");
  if (best !== null) {
    el.hidden = false;
    el.textContent = `Meilleur score : ${best}/4`;
  }
}
renderBlindBest();

function renderBlindRound() {
  const id = blindOrder[blindIndex];
  const track = TRACKS[id];
  blindAttempts = 0;
  $("#blind-progress").textContent = `Musique ${blindIndex + 1}/4 · Trouvées : ${blindScore}`;
  $("#blind-clue").textContent = track.clue;
  $("#blind-hint").textContent = track.hint;
  $("#blind-feedback").textContent = "";
  $("#blind-next").hidden = true;

  const box = $("#blind-options");
  box.innerHTML = "";
  shuffle(TRACK_ORDER).forEach((optId) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = `${TRACKS[optId].emoji} ${TRACKS[optId].title}`;
    b.addEventListener("click", () => {
      if (optId === id) {
        blindAttempts += 1;
        if (blindAttempts === 1) blindScore += 1;
        b.classList.add("is-correct");
        $$("button", box).forEach((x) => { x.disabled = true; });
        $("#blind-feedback").textContent = blindAttempts === 1
          ? `Exact ! 🎉 C’était « ${track.title} » de ${track.artist}.`
          : `Ouiii, c’était bien « ${track.title} » de ${track.artist}. Bien joué !`;
        $("#blind-next").hidden = false;
        $("#blind-next").textContent = blindIndex === 3 ? "Voir mon résultat →" : "Suivant →";
        burstFrom(b, 16);
        addHearts(1);
      } else {
        blindAttempts += 1;
        b.classList.add("is-wrong");
        b.disabled = true;
        $("#blind-feedback").textContent = "Pas grave, essaie encore — l’indice est dans les emojis 😉";
      }
    });
    box.appendChild(b);
  });
}

function startBlind() {
  blindOrder = shuffle(TRACK_ORDER);
  blindIndex = 0;
  blindScore = 0;
  $("#blind-result").hidden = true;
  $("#blind-box").hidden = false;
  renderBlindRound();
}

$("#blind-next").addEventListener("click", () => {
  blindIndex += 1;
  if (blindIndex < 4) { renderBlindRound(); return; }
  const prevBest = store.get("pauseMusicale.blindBest", null);
  if (prevBest === null || blindScore > prevBest) {
    store.set("pauseMusicale.blindBest", blindScore);
    renderBlindBest();
  }
  $("#blind-box").hidden = true;
  const res = $("#blind-result");
  res.hidden = false;
  const messages = [
    "Bonne oreille en devenir 🎧 Chaque musique a sa vibe — et tu les as toutes essayées.",
    "Pas mal du tout ! Encore un tour et les indices deviendront évidents.",
    "Très belle oreille ! Tu commences à reconnaître les ambiances rien qu’avec des emojis.",
    "Presque parfait… une seule musique t’a échappé. La revanche sera douce.",
    "Oreille en or 🎧✨ Tu connais les vibes de la pause par cœur.",
  ];
  $("#blind-result-title").textContent = `${blindScore}/4 — ${blindScore === 4 ? "parfait !" : "c’est fini !"}`;
  $("#blind-result-text").textContent = messages[blindScore];
  if (blindScore >= 3) burstFrom(res, 22);
});
$("#blind-restart").addEventListener("click", startBlind);
startBlind();

/* ---------- Carte à partager ---------- */
const cardSongSelect = $("#card-song");
TRACK_ORDER.forEach((id) => {
  const opt = document.createElement("option");
  opt.value = id;
  opt.textContent = `${TRACKS[id].emoji} ${TRACKS[id].title} — ${TRACKS[id].artist}`;
  cardSongSelect.appendChild(opt);
});

function todayLabel() {
  return new Date().toLocaleDateString("fr-FR", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
}

function updateShareCard() {
  const songId = cardSongSelect.value || dailySongId;
  const moodId = $("#card-mood").value || store.get("pauseMusicale.mood", "douce");
  const mood = MOODS[moodId];
  const phrase = $("#card-text").value.trim()
    || "20 secondes de musique, zéro pression.";
  $("#card-mood-label").textContent = `${mood.emoji} Mood : ${mood.label}`;
  $("#card-song-label").textContent = `${TRACKS[songId].title} — ${TRACKS[songId].artist}`;
  $("#card-phrase-label").textContent = phrase;
  $("#card-date").textContent = todayLabel();
}
cardSongSelect.addEventListener("change", updateShareCard);
$("#card-text").addEventListener("input", updateShareCard);
$("#card-mood").addEventListener("change", (e) => applyMood(e.target.value));

let cardStyle = "sunset";
$$(".style-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    cardStyle = btn.dataset.cardStyleValue;
    $$(".style-btn").forEach((b) => {
      const active = b === btn;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    $("#share-card").dataset.cardStyle = cardStyle;
  });
});

/* Partage natif / copie du lien */
$("#share-btn").addEventListener("click", async () => {
  const songId = cardSongSelect.value || dailySongId;
  const payload = {
    title: "Pause Musicale 🎧",
    text: `Ma pause du jour : ${TRACKS[songId].title} — ${TRACKS[songId].artist} 🎧 Une petite pause musicale, zéro pression.`,
    url: window.location.href,
  };
  if (navigator.share) {
    try { await navigator.share(payload); return; }
    catch (err) { if (err && err.name === "AbortError") return; }
  }
  copyLink();
});

async function copyLink() {
  try {
    await navigator.clipboard.writeText(window.location.href);
    toast("Lien copié 🔗 Colle-le où tu veux");
  } catch {
    const ta = document.createElement("textarea");
    ta.value = window.location.href;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    toast("Lien copié 🔗 Colle-le où tu veux");
  }
}
$("#copy-link-btn").addEventListener("click", copyLink);

/* Téléchargement de la carte en PNG (dessinée sur l’appareil) */
function wrapText(c, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (c.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  lines.forEach((l, i) => c.fillText(l, x, y + i * lineHeight));
  return lines.length;
}

function drawShareCard(onDone) {
  const songId = cardSongSelect.value || dailySongId;
  const moodId = $("#card-mood").value || "douce";
  const mood = MOODS[moodId];
  const track = TRACKS[songId];
  const phrase = $("#card-text").value.trim() || "20 secondes de musique, zéro pression.";
  const [c1, c2, c3] = CARD_STYLES[cardStyle] || CARD_STYLES.sunset;

  const cv = document.createElement("canvas");
  cv.width = 1080; cv.height = 1350;
  const c = cv.getContext("2d");

  const grad = c.createLinearGradient(0, 0, 1080, 1350);
  grad.addColorStop(0, c1);
  grad.addColorStop(0.55, c2);
  grad.addColorStop(1, c3);
  c.fillStyle = grad;
  c.fillRect(0, 0, 1080, 1350);

  /* halos décoratifs */
  const halo = (x, y, r, color) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  };
  halo(150, 120, 420, "rgba(255,255,255,.20)");
  halo(950, 1180, 460, "rgba(255,255,255,.16)");

  /* petit vinyle décoratif */
  c.save();
  c.translate(888, 196);
  c.beginPath(); c.arc(0, 0, 104, 0, Math.PI * 2);
  c.fillStyle = "rgba(10,6,18,.78)"; c.fill();
  c.beginPath(); c.arc(0, 0, 104, 0, Math.PI * 2);
  c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 3; c.stroke();
  [78, 58].forEach((r) => {
    c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2);
    c.strokeStyle = "rgba(255,255,255,.16)"; c.lineWidth = 4; c.stroke();
  });
  c.beginPath(); c.arc(0, 0, 34, 0, Math.PI * 2);
  c.fillStyle = c3; c.fill();
  c.fillStyle = "#fff";
  c.font = "34px serif";
  c.textAlign = "center"; c.textBaseline = "middle";
  c.fillText("♪", 0, 3);
  c.restore();

  c.textAlign = "center";
  c.fillStyle = "#ffffff";
  c.globalAlpha = 0.92;
  c.font = "700 34px Outfit, Arial, sans-serif";
  c.fillText("🎧  P A U S E   M U S I C A L E", 540, 132);
  c.globalAlpha = 1;

  /* cœur central */
  c.save();
  c.translate(540, 330);
  c.scale(6.2, 6.2);
  c.beginPath();
  c.moveTo(0, 5);
  c.bezierCurveTo(0, 1, -8, -1, -8, 3);
  c.bezierCurveTo(-8, 7, -3, 10, 0, 14);
  c.bezierCurveTo(3, 10, 8, 7, 8, 3);
  c.bezierCurveTo(8, -1, 0, 1, 0, 5);
  c.closePath();
  const heartGrad = c.createLinearGradient(-50, -40, 50, 90);
  heartGrad.addColorStop(0, "#ffffff");
  heartGrad.addColorStop(1, c3);
  c.fillStyle = heartGrad;
  c.shadowColor = "rgba(0,0,0,.35)";
  c.shadowBlur = 34;
  c.fill();
  c.restore();

  c.font = "800 96px Fraunces, Georgia, serif";
  c.fillStyle = "#ffffff";
  c.fillText("Ma pause du jour", 540, 560);

  c.font = "700 44px Outfit, Arial, sans-serif";
  c.fillText(`${mood.emoji}  Mood : ${mood.label}`, 540, 655);

  c.font = "800 56px Outfit, Arial, sans-serif";
  const songLine = `${track.title}`;
  c.fillText(songLine, 540, 745);
  c.font = "600 42px Outfit, Arial, sans-serif";
  c.globalAlpha = 0.9;
  c.fillText(`— ${track.artist} —`, 540, 812);
  c.globalAlpha = 1;

  c.font = "500 40px Outfit, Arial, sans-serif";
  wrapText(c, `« ${phrase} »`, 540, 945, 780, 54, 3);

  c.font = "600 32px Outfit, Arial, sans-serif";
  c.globalAlpha = 0.85;
  c.fillText(todayLabel(), 540, 1165);
  c.globalAlpha = 1;

  c.font = "700 28px Outfit, Arial, sans-serif";
  c.fillText("C L I Q U E   ·   É C O U T E   ·   S O U R I S", 540, 1245);

  /* notes de musique en signature */
  c.font = "44px serif";
  c.globalAlpha = 0.55;
  c.fillText("♪   ♫   ♪", 540, 1312);
  c.globalAlpha = 1;

  if (cv.toBlob) {
    cv.toBlob((blob) => onDone(blob), "image/png");
  } else {
    onDone(null, cv);
  }
}

$("#download-btn").addEventListener("click", () => {
  drawShareCard((blob, fallbackCanvas) => {
    const url = blob ? URL.createObjectURL(blob) : fallbackCanvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = "pause-musicale-ma-pause.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { if (blob) URL.revokeObjectURL(url); }, 4000);
    toast("Carte téléchargée 💌 Prête pour ta story");
    addHearts(1);
  });
});

/* ---------- Enveloppe surprise ---------- */
const envelopeBtn = $("#envelope");
const letter = $("#letter");
let letterOpenedOnce = false;
envelopeBtn.addEventListener("click", () => {
  const open = letter.classList.toggle("open");
  envelopeBtn.setAttribute("aria-expanded", String(open));
  $("#envelope-label").textContent = open ? "Tape pour refermer doucement" : "Tape pour ouvrir ton enveloppe";
  if (open) {
    burstFrom($("#envelope .envelope-seal"), 20);
    if (!letterOpenedOnce) { addHearts(1); letterOpenedOnce = true; }
  }
});

$("#heart-storm").addEventListener("click", (e) => {
  burst(e.clientX, e.clientY, 30);
  burstFrom($("#envelope .envelope-seal"), 18);
  addHearts(2);
  toast("Pluie de cœurs reçue ❤️");
});

/* ---------- Mode 20 secondes ---------- */
const quickDialog = $("#quick-dialog");
let quickSongId = dailySongId;
$("#quick-btn").addEventListener("click", () => {
  quickSongId = TRACK_ORDER[Math.floor(Math.random() * TRACK_ORDER.length)];
  $("#quick-phrase").textContent =
    QUICK_PHRASES[Math.floor(Math.random() * QUICK_PHRASES.length)];
  $("#quick-song").textContent = trackLabel(quickSongId);
  if (typeof quickDialog.showModal === "function" && !quickDialog.open) {
    quickDialog.showModal();
  } else {
    toast("⚡ 20 secondes : une musique et un sourire, c’est tout.");
    loadTrack(quickSongId, true);
  }
});
$("#quick-listen").addEventListener("click", () => {
  quickDialog.close();
  loadTrack(quickSongId, true);
});

/* ---------- Navigation basse : section active ---------- */
const navLinks = $$(".bottom-nav a");
const sectionObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    navLinks.forEach((a) => {
      a.classList.toggle("is-active", a.dataset.nav === entry.target.id);
    });
  });
}, { rootMargin: "-38% 0px -52% 0px" });
["accueil", "mood", "musique", "jeux", "carte", "surprise"].forEach((id) => {
  const el = document.getElementById(id);
  if (el) sectionObserver.observe(el);
});

/* ---------- Démarrage ---------- */
renderHearts();
cardSongSelect.value = dailySongId;
updateShareCard();
$$(".heart-chip")[0]?.addEventListener("click", (e) => burstFrom(e.currentTarget, 12));
