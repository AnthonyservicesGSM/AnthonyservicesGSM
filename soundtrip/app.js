"use strict";
/* ─────────────────────────────────────────────────────────────
   SoundTrip — app.js
   Nouvelle stratégie : AUCUN scroll, AUCUN quiz.
   Un voyage plein écran en 4 mondes musicaux, un lecteur
   intégré piloté par l’API YouTube officielle (play / pause /
   progression / suivant), et un final « chanson préférée »
   prêt à télécharger pour la story.
   Rien ne joue tout seul : la musique démarre au tap sur ▶.
   ───────────────────────────────────────────────────────────── */

/* ---------- Données : 4 chansons, 4 mondes ---------- */
const TRACKS = {
  "body-soul": {
    title: "Body & Soul", titleHtml: "Body <em>&amp; Soul</em>", artist: "Joeboy",
    video: "pHyvA3hYnV8", emoji: "💛", world: "Douceur dorée",
    phrase: "La première chanson, comme un rayon de soleil posé sur la journée. Pour te dire doucement : reste là, écoute.",
    cardLine: "La douceur dorée qui reste en tête toute la journée 💛",
    colors: ["#2b1032", "#93305c", "#ff9a3d"],
  },
  "rhythm-blues": {
    title: "Rhythm & Blues", titleHtml: "Rhythm <em>&amp; Blues</em>", artist: "Ayra Starr",
    video: "liicBNoMs8Y", emoji: "🎸", world: "Groove nocturne",
    phrase: "La deuxième, pour danser doucement dans ta chambre, casque sur les oreilles, le sourire accroché aux lèvres.",
    cardLine: "Le groove nocturne qui donne envie de bouger la tête 🎸",
    colors: ["#07182e", "#1d3a6e", "#ec4899"],
  },
  "oh-no": {
    title: "Oh No", titleHtml: "Oh No", artist: "Oberz ft. FOLA",
    video: "CrqCBehuPKE", emoji: "😅", world: "Sourire en coin",
    phrase: "La troisième : un « oh no » qui fait sourire — celui de quelqu’un qui a trop couru, puis qui a osé s’ouvrir.",
    cardLine: "Le petit sourire en coin, version musique 😅",
    colors: ["#07231c", "#14532d", "#f59e0b"],
  },
  "waf": {
    title: "waf", titleHtml: "waf", artist: "FOLA",
    video: "rqJHT0uwI10", emoji: "✨", world: "Rêve éveillé",
    phrase: "La dernière : trois toutes petites lettres minuscules, et la tête part très loin dans les étoiles.",
    cardLine: "Trois lettres, et la tête dans les étoiles ✨",
    colors: ["#171233", "#4c1d95", "#818cf8"],
  },
};
const TRACK_ORDER = Object.keys(TRACKS);
const FINALE_INDEX = TRACK_ORDER.length; // 4

/* ---------- Utilitaires ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* mode privé */ }
  },
};

function fmtTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let toastTimer = null;
function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function todayLabel() {
  return new Date().toLocaleDateString("fr-FR", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
}

/* ---------- Mode calme ---------- */
let calmMode = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  || store.get("soundtrip.calm", false);
let staticDirty = true;
function applyCalm() {
  document.body.classList.toggle("calm", calmMode);
  $("#calm-toggle").setAttribute("aria-pressed", String(calmMode));
  staticDirty = true;
}
$("#calm-toggle").addEventListener("click", () => {
  calmMode = !calmMode;
  store.set("soundtrip.calm", calmMode);
  applyCalm();
  toast(calmMode ? "Mode calme 🌙" : "Le voyage s’anime de nouveau ✨");
});

/* ---------- Canvas : le monde animé de chaque chanson ---------- */
const canvas = $("#scene-canvas");
const ctx = canvas.getContext("2d");
let W = 0, H = 0;
function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  canvas.style.width = W + "px"; canvas.style.height = H + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  staticDirty = true;
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

function drawHeartAt(x, y, size, color, alpha, rot = 0) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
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

let particles = null;
function buildParticles(worldKey) {
  const seeds = { "body-soul": 11, "rhythm-blues": 23, "oh-no": 37, "waf": 53, "finale": 71 };
  const rand = mulberry32(seeds[worldKey] || 1);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const track = TRACKS[worldKey];
  const palette = track ? track.colors : ["#ff6b9d", "#ffb347", "#c084fc"];

  particles = {
    hearts: Array.from({ length: 20 }, () => ({
      x: rand(), y: rand(), size: 9 + rand() * 17,
      speed: 0.02 + rand() * 0.045, phase: rand() * Math.PI * 2,
      color: pick(palette.slice(1)), fall: worldKey === "finale",
    })),
    stars: Array.from({ length: 90 }, () => ({
      x: rand(), y: rand() * 0.85, r: 0.7 + rand() * 1.9,
      phase: rand() * Math.PI * 2, tw: 0.6 + rand() * 1.8,
      sparkle: rand() > 0.86,
    })),
    orbs: Array.from({ length: 14 }, (_, i) => ({
      x: 0.06 + rand() * 0.88, y: 0.18 + rand() * 0.62, r: 12 + rand() * 30,
      phase: rand() * Math.PI * 2, speed: 0.7 + rand() * 1.4,
      color: pick(palette), i,
    })),
  };
}

const bursts = [];
function burst(clientX, clientY, count = 18) {
  if (calmMode) return;
  const colors = ["#ff6b9d", "#ffb347", "#c084fc", "#22d3ee", "#34d399"];
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 220;
    bursts.push({
      x: clientX, y: clientY,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 60,
      size: 8 + Math.random() * 13,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 1, decay: 0.55 + Math.random() * 0.5,
      rot: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 4,
    });
  }
}
function burstFrom(el, count = 18) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  burst(r.left + r.width / 2, r.top + r.height / 2, count);
}

let isPlaying = false;
function drawScene(t, dt) {
  ctx.clearRect(0, 0, W, H);
  if (!particles) return;
  const world = document.body.dataset.world || "body-soul";
  const track = TRACKS[world];
  const palette = track ? track.colors : ["#ff6b9d", "#ffb347", "#c084fc"];
  const energy = isPlaying ? 1 : 0.35;

  /* Halo central qui respire */
  const pulse = 1 + Math.sin(t * 1.3) * 0.06 * (0.5 + energy);
  const glowR = Math.min(W, H) * 0.42 * pulse;
  const glow = ctx.createRadialGradient(W / 2, H * 0.38, 0, W / 2, H * 0.38, glowR);
  glow.addColorStop(0, palette[1] + "55");
  glow.addColorStop(1, palette[1] + "00");
  ctx.fillStyle = glow;
  ctx.fillRect(W / 2 - glowR, H * 0.38 - glowR, glowR * 2, glowR * 2);

  /* Étoiles (univers nuit / rêve / final) */
  if (world === "waf" || world === "rhythm-blues" || world === "finale") {
    for (const s of particles.stars) {
      const a = 0.2 + 0.75 * Math.abs(Math.sin(t * s.tw + s.phase));
      ctx.globalAlpha = a;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
      ctx.fill();
      if (s.sparkle) {
        const sx = s.x * W, sy = s.y * H, L = s.r * 5;
        ctx.globalAlpha = a * 0.7;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(sx - L, sy); ctx.lineTo(sx + L, sy);
        ctx.moveTo(sx, sy - L); ctx.lineTo(sx, sy + L);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  /* Cœurs qui montent (douceur) ou retombent (final) */
  if (world === "body-soul" || world === "finale") {
    for (const h of particles.hearts) {
      const dir = h.fall ? 1 : -1;
      h.y += dir * h.speed * dt * (h.fall ? 0.55 : 1);
      if (!h.fall && h.y < -0.05) { h.y = 1.05; h.x = Math.random(); }
      if (h.fall && h.y > 1.05) { h.y = -0.05; h.x = Math.random(); }
      const x = h.x * W + Math.sin(t * 0.9 + h.phase) * 16;
      drawHeartAt(x, h.y * H, h.size, h.color, 0.55, Math.sin(t + h.phase) * 0.25);
    }
  }

  /* Orbes rebondissantes (oh no) + dérive douce (autres mondes) */
  if (world === "oh-no") {
    for (const o of particles.orbs) {
      const bounce = Math.abs(Math.sin(t * o.speed * (0.6 + energy * 0.7) + o.phase));
      const y = o.y * H - bounce * H * 0.16;
      const squash = 1 + Math.sin(t * o.speed * 2 + o.phase) * 0.1;
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = o.color;
      ctx.beginPath();
      ctx.ellipse(o.x * W, y, o.r * squash, o.r / squash, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (world === "waf" || world === "rhythm-blues") {
    for (const o of particles.orbs) {
      const x = ((o.x + Math.sin(t * 0.12 * o.speed + o.phase) * 0.03 + 1) % 1) * W;
      const y = o.y * H + Math.cos(t * 0.16 * o.speed + o.phase) * 18;
      ctx.save();
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = o.color;
      ctx.beginPath();
      ctx.arc(x, y, o.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /* Égaliseur du groove : pulse seulement quand la musique joue */
  if (world === "rhythm-blues") {
    const n = clamp(Math.floor(W / 30), 10, 26);
    const bw = W / n;
    const beat = Math.pow(Math.max(Math.sin(t * 2.4), 0), 3) * energy;
    const grad = ctx.createLinearGradient(0, H, 0, H * 0.55);
    grad.addColorStop(0, palette[1]);
    grad.addColorStop(1, palette[2]);
    ctx.fillStyle = grad;
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < n; i++) {
      const hgt = (18
        + Math.abs(Math.sin(t * (1.4 + energy) + i * 0.85)) * H * 0.13
        + beat * H * 0.1 * (i % 4 === 0 ? 1 : 0.4)) ;
      const x = i * bw + bw * 0.22;
      const wbar = bw * 0.56;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, H - hgt, wbar, hgt, [wbar / 2, wbar / 2, 0, 0]);
      else ctx.rect(x, H - hgt, wbar, hgt);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* Explosion de cœurs par-dessus tout */
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vy += 320 * dt;
    b.rot += b.vr * dt;
    b.life -= b.decay * dt;
    if (b.life <= 0) { bursts.splice(i, 1); continue; }
    drawHeartAt(b.x, b.y, b.size, b.color, clamp(b.life, 0, 1), b.rot);
  }
}

let lastTs = performance.now();
function fxLoop(ts) {
  requestAnimationFrame(fxLoop);
  const dt = clamp((ts - lastTs) / 1000, 0, 0.05);
  lastTs = ts;
  if (document.hidden) return;
  if (calmMode) {
    if (staticDirty) { drawScene(1.6, 0); staticDirty = false; }
    return;
  }
  drawScene(ts / 1000, dt);
}
requestAnimationFrame(fxLoop);

/* ---------- Lecteur intégré (API YouTube officielle) ---------- */
let ytPlayer = null;
let ytReady = false;
let pendingCue = null;
let currentVideoId = null;
let scrubbing = false;
let endedHandledFor = null;

const playBtn = $("#play-btn");
const playIcon = $("#play-icon");
const seekEl = $("#seek");
const fallbackBtn = $("#yt-fallback");

function currentTrackId() {
  return TRACK_ORDER[clamp(currentScene, 0, TRACK_ORDER.length - 1)];
}
function watchUrl(trackId) {
  return `https://www.youtube.com/watch?v=${TRACKS[trackId].video}`;
}

function setPlayingUI(playing) {
  isPlaying = playing;
  document.body.classList.toggle("is-playing", playing);
  playIcon.textContent = playing ? "❚❚" : "▶";
  playBtn.setAttribute("aria-label", playing ? "Mettre en pause" : "Écouter la musique");
  $("#controls-hint").textContent = playing ? "♪ en écoute…" : (ytReady ? "touche ▶ et voyage" : "chargement du lecteur…");
}

function markApiFailed() {
  ytReady = false;
  fallbackBtn.hidden = false;
  $("#controls-hint").textContent = "▶ ouvre sur YouTube";
}

window.onYouTubeIframeAPIReady = () => {
  try {
    ytPlayer = new YT.Player("yt-player", {
      width: "100%", height: "100%",
      playerVars: { rel: 0, modestbranding: 1, playsinline: 1, iv_load_policy: 3 },
      events: {
        onReady() {
          ytReady = true;
          fallbackBtn.hidden = true;
          $("#controls-hint").textContent = "touche ▶ et voyage";
          if (pendingCue) {
            const p = pendingCue;
            pendingCue = null;
            cueOrLoad(p.trackId, p.autoplay);
          } else {
            cueOrLoad(currentTrackId(), false);
          }
        },
        onStateChange(e) {
          if (e.data === YT.PlayerState.PLAYING) {
            setPlayingUI(true);
          } else if (e.data === YT.PlayerState.PAUSED) {
            setPlayingUI(false);
          } else if (e.data === YT.PlayerState.ENDED) {
            setPlayingUI(false);
            handleTrackEnded(currentTrackId());
          }
        },
        onError() {
          toast("Cette vidéo ne veut pas se lire ici — ▶ pour l’ouvrir sur YouTube");
          setPlayingUI(false);
        },
      },
    });
  } catch {
    markApiFailed();
  }
};

(function loadYouTubeApi() {
  const s = document.createElement("script");
  s.src = "https://www.youtube.com/iframe_api";
  s.async = true;
  document.head.appendChild(s);
  setTimeout(() => { if (!ytReady && !ytPlayer) markApiFailed(); }, 7000);
})();

function cueOrLoad(trackId, autoplay) {
  const track = TRACKS[trackId];
  if (!track) return;
  currentVideoId = track.video;
  endedHandledFor = null;
  if (!ytReady || !ytPlayer) {
    pendingCue = { trackId, autoplay };
    return;
  }
  try {
    if (autoplay) ytPlayer.loadVideoById(track.video);
    else ytPlayer.cueVideoById(track.video);
    setPlayingUI(false);
    seekEl.value = "0";
    seekEl.style.setProperty("--p", "0%");
    $("#time-cur").textContent = "0:00";
  } catch {
    markApiFailed();
  }
}

function togglePlay() {
  const trackId = currentTrackId();
  if (!ytReady || !ytPlayer) {
    window.open(watchUrl(trackId), "_blank", "noopener");
    return;
  }
  try {
    if (isPlaying) ytPlayer.pauseVideo();
    else ytPlayer.playVideo();
  } catch {
    window.open(watchUrl(trackId), "_blank", "noopener");
  }
}
playBtn.addEventListener("click", togglePlay);
fallbackBtn.addEventListener("click", () => {
  if (ytReady && ytPlayer) { togglePlay(); return; }
  window.open(watchUrl(currentTrackId()), "_blank", "noopener");
});

/* Progression + remplissage de la barre de la scène courante */
setInterval(() => {
  if (!ytReady || !ytPlayer) return;
  let dur = 0, cur = 0;
  try {
    dur = ytPlayer.getDuration() || 0;
    cur = ytPlayer.getCurrentTime() || 0;
  } catch { return; }
  if (dur > 0) {
    $("#time-dur").textContent = fmtTime(dur);
    const pct = (cur / dur) * 100;
    if (!scrubbing) {
      seekEl.value = String(Math.round((cur / dur) * 1000));
      seekEl.style.setProperty("--p", pct + "%");
      $("#time-cur").textContent = fmtTime(cur);
    }
    if (currentScene < FINALE_INDEX && currentVideoId === TRACKS[currentTrackId()].video) {
      const fill = $(`.story-bar[data-goto="${currentScene}"] .story-fill`);
      if (fill) fill.style.width = pct + "%";
    }
  }
}, 400);

seekEl.addEventListener("input", () => {
  scrubbing = true;
  const pct = Number(seekEl.value) / 10;
  seekEl.style.setProperty("--p", pct + "%");
  if (ytReady && ytPlayer) {
    try {
      const dur = ytPlayer.getDuration() || 0;
      if (dur > 0) $("#time-cur").textContent = fmtTime((pct / 100) * dur);
    } catch { /* ignore */ }
  }
});
seekEl.addEventListener("change", () => {
  scrubbing = false;
  if (ytReady && ytPlayer) {
    try {
      const dur = ytPlayer.getDuration() || 0;
      const target = (Number(seekEl.value) / 1000) * dur;
      ytPlayer.seekTo(target, true);
      $("#time-cur").textContent = fmtTime(target);
    } catch { /* ignore */ }
  }
});

/* ---------- Navigation entre les mondes ---------- */
let currentScene = 0;
const songSceneEl = $("#song-scene");
const finaleEl = $("#finale");
const prevSceneBtn = $("#prev-scene");
const nextSceneBtn = $("#next-scene");
const storyFills = $$(".story-bar .story-fill");

function updateStoryBars() {
  storyFills.forEach((fill, i) => {
    if (i < currentScene) fill.style.width = "100%";
    else if (i > currentScene) fill.style.width = "0%";
    else if (i === FINALE_INDEX) fill.style.width = "100%";
    /* scène chanson courante : la largeur est pilotée par la progression */
  });
}

function goScene(idx, { autoplay = false } = {}) {
  const next = clamp(idx, 0, FINALE_INDEX);
  currentScene = next;
  const isFinale = next === FINALE_INDEX;
  const trackId = TRACK_ORDER[clamp(next, 0, TRACK_ORDER.length - 1)];
  const track = TRACKS[trackId];

  document.body.dataset.world = isFinale ? "finale" : trackId;
  buildParticles(isFinale ? "finale" : trackId);
  staticDirty = true;

  songSceneEl.hidden = isFinale;
  finaleEl.hidden = !isFinale;

  prevSceneBtn.disabled = next === 0;
  nextSceneBtn.disabled = isFinale;
  nextSceneBtn.setAttribute("aria-label", next === FINALE_INDEX - 1 ? "Aller au final 💛" : "Chanson suivante");

  updateStoryBars();

  /* Métadonnées lecteur */
  $("#track-title").textContent = track.title;
  $("#track-artist").textContent = track.artist;
  $("#yt-link").href = watchUrl(trackId);
  $("#yt-fallback-label").textContent = `Écouter « ${track.title} »`;

  if (!isFinale) {
    $("#scene-kicker").textContent = `Monde ${next + 1} · ${track.world}`;
    $("#scene-title").innerHTML = track.titleHtml;
    $("#scene-artist").textContent = `${track.emoji} ${track.artist}`;
    $("#scene-phrase").textContent = track.phrase;
    if (!calmMode && songSceneEl.animate) {
      songSceneEl.animate(
        [
          { opacity: 0.2, transform: "translateY(16px) scale(.985)" },
          { opacity: 1, transform: "translateY(0) scale(1)" },
        ],
        { duration: 480, easing: "ease-out" },
      );
    }
    cueOrLoad(trackId, autoplay);
  } else {
    /* Le final se vit au calme : on met la musique en pause */
    if (ytReady && ytPlayer) {
      try { ytPlayer.pauseVideo(); } catch { /* ignore */ }
    }
    setPlayingUI(false);
    if (favoriteTrackId) renderFavorite(favoriteTrackId, false);
  }
}

function handleTrackEnded(trackId) {
  if (endedHandledFor === trackId) return;
  endedHandledFor = trackId;
  if (currentScene < FINALE_INDEX - 1) {
    toast("🎵 Chanson suivante…");
    goScene(currentScene + 1, { autoplay: true });
  } else if (currentScene === FINALE_INDEX - 1) {
    goScene(FINALE_INDEX);
  }
}

prevSceneBtn.addEventListener("click", () => goScene(currentScene - 1));
nextSceneBtn.addEventListener("click", () => goScene(currentScene + 1));
$$(".story-bar").forEach((bar) => {
  bar.addEventListener("click", () => goScene(Number(bar.dataset.goto)));
});

$("#prev-track").addEventListener("click", () => {
  if (ytReady && ytPlayer) {
    try {
      if ((ytPlayer.getCurrentTime() || 0) > 4) { ytPlayer.seekTo(0, true); return; }
    } catch { /* ignore */ }
  }
  goScene(currentScene - 1, { autoplay: true });
});
$("#next-track").addEventListener("click", () => {
  goScene(currentScene + 1, { autoplay: true });
});

/* Glisser horizontal pour changer de monde */
let touchStart = null;
const stageEl = $("#stage");
stageEl.addEventListener("touchstart", (e) => {
  if (e.target.closest("button, a, input, .player-card, .finale")) return;
  const t = e.changedTouches[0];
  touchStart = { x: t.clientX, y: t.clientY };
}, { passive: true });
stageEl.addEventListener("touchend", (e) => {
  if (!touchStart) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - touchStart.x;
  const dy = t.clientY - touchStart.y;
  touchStart = null;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) {
    goScene(currentScene + (dx < 0 ? 1 : -1));
  }
}, { passive: true });

/* Clavier */
document.addEventListener("keydown", (e) => {
  if ($("#entry").classList.contains("gone") === false) return;
  if (e.key === "ArrowRight") goScene(currentScene + 1);
  else if (e.key === "ArrowLeft") goScene(currentScene - 1);
  else if (e.key === " " && (e.target === document.body || e.target === canvas)) {
    e.preventDefault();
    togglePlay();
  }
});

/* ---------- Final : chanson préférée + image story 9:16 ---------- */
let favoriteTrackId = store.get("soundtrip.favorite", null);
if (favoriteTrackId && !TRACKS[favoriteTrackId]) favoriteTrackId = null;

const favGrid = $("#fav-grid");
TRACK_ORDER.forEach((id) => {
  const t = TRACKS[id];
  const b = document.createElement("button");
  b.type = "button";
  b.className = "fav-btn";
  b.dataset.fav = id;
  b.innerHTML = `<span class="fav-emoji" aria-hidden="true">${t.emoji}</span><strong></strong><small></small>`;
  b.querySelector("strong").textContent = t.title;
  b.querySelector("small").textContent = t.artist;
  b.setAttribute("aria-label", `Garder « ${t.title} » de ${t.artist} comme chanson préférée`);
  b.addEventListener("click", () => selectFavorite(id, b));
  favGrid.appendChild(b);
});

function renderFavorite(trackId, celebrate = true) {
  const t = TRACKS[trackId];
  if (!t) return;
  $$(".fav-btn").forEach((b) => b.classList.toggle("is-chosen", b.dataset.fav === trackId));
  $("#fav-result").hidden = false;
  $("#fav-card").style.background = `linear-gradient(165deg, ${t.colors[0]}, ${t.colors[1]} 55%, ${t.colors[2]})`;
  $("#fav-card-title").textContent = t.title;
  $("#fav-card-artist").textContent = t.artist;
  $("#fav-card-line").textContent = t.cardLine;
  $("#fav-card-date").textContent = todayLabel();
  void celebrate;
}

function selectFavorite(trackId, btnEl) {
  favoriteTrackId = trackId;
  store.set("soundtrip.favorite", trackId);
  renderFavorite(trackId);
  burstFrom(btnEl, 24);
  toast(`💛 ${TRACKS[trackId].title} — ta chanson préférée du voyage`);
}

$("#fav-listen").addEventListener("click", () => {
  if (!favoriteTrackId) return;
  goScene(TRACK_ORDER.indexOf(favoriteTrackId), { autoplay: true });
});
$("#fav-restart").addEventListener("click", () => goScene(0));

/* Dessin de l’image story (1080 × 1920) */
function drawStoryCard(track) {
  const cv = document.createElement("canvas");
  cv.width = 1080; cv.height = 1920;
  const c = cv.getContext("2d");
  const [c1, c2, c3] = track.colors;

  const grad = c.createLinearGradient(0, 0, 1080, 1920);
  grad.addColorStop(0, c1);
  grad.addColorStop(0.55, c2);
  grad.addColorStop(1, c3);
  c.fillStyle = grad;
  c.fillRect(0, 0, 1080, 1920);

  const rand = mulberry32(99);
  for (let i = 0; i < 80; i++) {
    c.globalAlpha = 0.15 + rand() * 0.6;
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.arc(rand() * 1080, rand() * 1920, 1 + rand() * 3.4, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;

  const halo = (x, y, r, color) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  };
  halo(180, 180, 480, "rgba(255,255,255,.20)");
  halo(920, 1680, 520, "rgba(255,255,255,.16)");

  /* Vinyle décoratif */
  c.save();
  c.translate(872, 250);
  c.beginPath(); c.arc(0, 0, 118, 0, Math.PI * 2);
  c.fillStyle = "rgba(10,6,18,.8)"; c.fill();
  c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 3; c.stroke();
  [88, 64].forEach((r) => {
    c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2);
    c.strokeStyle = "rgba(255,255,255,.16)"; c.lineWidth = 4; c.stroke();
  });
  c.beginPath(); c.arc(0, 0, 38, 0, Math.PI * 2);
  c.fillStyle = c3; c.fill();
  c.fillStyle = "#fff";
  c.font = "40px serif";
  c.textAlign = "center"; c.textBaseline = "middle";
  c.fillText("♪", 0, 4);
  c.restore();

  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  c.fillStyle = "#ffffff";
  c.globalAlpha = 0.94;
  c.font = "700 36px Outfit, Arial, sans-serif";
  c.fillText("🎬  S O U N D T R I P", 540, 170);
  c.globalAlpha = 1;

  /* Grand cœur */
  c.save();
  c.translate(540, 430);
  c.scale(8.4, 8.4);
  c.beginPath();
  c.moveTo(0, 5);
  c.bezierCurveTo(0, 1, -8, -1, -8, 3);
  c.bezierCurveTo(-8, 7, -3, 10, 0, 14);
  c.bezierCurveTo(3, 10, 8, 7, 8, 3);
  c.bezierCurveTo(8, -1, 0, 1, 0, 5);
  c.closePath();
  const hg = c.createLinearGradient(-60, -50, 60, 110);
  hg.addColorStop(0, "#ffffff");
  hg.addColorStop(1, c3);
  c.fillStyle = hg;
  c.shadowColor = "rgba(0,0,0,.35)";
  c.shadowBlur = 40;
  c.fill();
  c.restore();

  c.font = "700 40px Outfit, Arial, sans-serif";
  c.fillStyle = "#ffffff";
  c.globalAlpha = 0.94;
  c.fillText("MA CHANSON PRÉFÉRÉE DU VOYAGE", 540, 760);
  c.globalAlpha = 1;

  /* Titre ajusté pour tenir en largeur */
  let size = 118;
  c.font = `800 ${size}px Fraunces, Georgia, serif`;
  while (c.measureText(track.title).width > 900 && size > 52) {
    size -= 6;
    c.font = `800 ${size}px Fraunces, Georgia, serif`;
  }
  c.fillText(track.title, 540, 890);

  c.font = "700 54px Outfit, Arial, sans-serif";
  c.fillText(track.artist, 540, 975);

  c.font = "500 42px Outfit, Arial, sans-serif";
  const words = track.cardLine.split(/\s+/);
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (c.measureText(test).width > 800 && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  lines.slice(0, 3).forEach((l, i) => c.fillText(l, 540, 1105 + i * 56));

  c.font = "600 34px Outfit, Arial, sans-serif";
  c.globalAlpha = 0.88;
  c.fillText(todayLabel(), 540, 1620);
  c.globalAlpha = 1;

  c.font = "700 30px Outfit, Arial, sans-serif";
  c.fillText("4  C H A N S O N S   ·   4   M O N D E S", 540, 1710);

  c.font = "46px serif";
  c.globalAlpha = 0.55;
  c.fillText("♪    ♫    ♪", 540, 1805);
  c.globalAlpha = 1;

  return cv;
}

function storyBlob() {
  return new Promise((resolve) => {
    const track = TRACKS[favoriteTrackId || currentTrackId()];
    const cv = drawStoryCard(track);
    if (cv.toBlob) cv.toBlob((b) => resolve(b), "image/png");
    else resolve(null);
  });
}

$("#fav-download").addEventListener("click", async () => {
  const track = TRACKS[favoriteTrackId || currentTrackId()];
  const blob = await storyBlob();
  const cv = drawStoryCard(track);
  const url = blob ? URL.createObjectURL(blob) : cv.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = url;
  a.download = "soundtrip-ma-chanson-preferee.png";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => { if (blob) URL.revokeObjectURL(url); }, 4000);
  toast("Image story téléchargée 💛");
});

$("#fav-share").addEventListener("click", async () => {
  const track = TRACKS[favoriteTrackId || currentTrackId()];
  const text = `Ma chanson préférée du voyage SoundTrip : ${track.title} — ${track.artist} 🎬💛`;
  const url = window.location.href;
  try {
    const blob = await storyBlob();
    if (blob && navigator.canShare && navigator.canShare({ files: [new File([blob], "soundtrip.png", { type: "image/png" })] })) {
      await navigator.share({ files: [new File([blob], "soundtrip.png", { type: "image/png" })], title: "SoundTrip 🎬", text, url });
      return;
    }
    if (navigator.share) { await navigator.share({ title: "SoundTrip 🎬", text, url }); return; }
    throw new Error("no-share");
  } catch (err) {
    if (err && err.name === "AbortError") return;
    try {
      await navigator.clipboard.writeText(url);
      toast("Lien copié 🔗");
    } catch {
      toast("Copie ce lien pour le partager 🔗");
    }
  }
});

/* ---------- Entrée dans le voyage ---------- */
$("#start-btn").addEventListener("click", () => {
  $("#entry").classList.add("gone");
  burst(window.innerWidth / 2, window.innerHeight * 0.42, 26);
  if (ytReady && ytPlayer && !currentVideoId) cueOrLoad(currentTrackId(), false);
  toast("🎬 Bienvenue dans le voyage — tape ▶ pour la première chanson");
});

/* ---------- Démarrage ---------- */
applyCalm();
goScene(0);
