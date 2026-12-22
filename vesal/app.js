/* VESAL — « Minuit au Salon » (Partie 1 : les fondations)
   Scène témoin : un coin du salon avec sapin, chat et lampe.
   Three.js (MIT, dossier vendor/) — modèles 100 % procéduraux et originaux,
   aucun asset externe à télécharger. Voir README.md (licences).
   Architecture prévue pour les Parties 2 et 3 : interactions communes
   (INTERACTIONS), réglages versionnés (vesal.v1), vœux persistants. */
import * as THREE from 'three';

/* ================= Constantes & état ================= */
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const CLE = 'vesal.v1';
const URL_INSTA = 'https://www.instagram.com/_teddy_flex';
const SAPIN = { x: -3.5, z: -2.5 };
const DUREE_ANIM = 86400000;

const reglagesDefaut = {
  qualite: 'moyen', son: true, halos: true, contours: true, vignette: true,
  neige: true, sensibilite: 1, mode: 'fete', cible: '2027-01-01T00:00',
  masqueMini: false,
};
let sauvegarde = { prenom: '', reglages: { ...reglagesDefaut }, voeux: [] };
try {
  const brut = localStorage.getItem(CLE);
  if (brut) { const p = JSON.parse(brut); if (p && p.reglages) sauvegarde = { prenom: p.prenom || '', reglages: { ...reglagesDefaut, ...p.reglages }, voeux: Array.isArray(p.voeux) ? p.voeux : [] }; }
} catch (e) { /* stockage indisponible : on continue en mémoire */ }
let R = sauvegarde.reglages;
// Compatibilité anciens navigateurs sans roundRect (Safari < 16)
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h) {
    this.moveTo(x + 8, y); this.lineTo(x + w - 8, y); this.quadraticCurveTo(x + w, y, x + w, y + 8);
    this.lineTo(x + w, y + h - 8); this.quadraticCurveTo(x + w, y + h, x + w - 8, y + h);
    this.lineTo(x + 8, y + h); this.quadraticCurveTo(x, y + h, x, y + h - 8);
    this.lineTo(x, y + 8); this.quadraticCurveTo(x, y, x + 8, y); this.closePath();
    return this;
  };
}
const sauver = () => { try { localStorage.setItem(CLE, JSON.stringify(sauvegarde)); } catch (e) {} };
const cibleMs = () => { const t = new Date(R.cible).getTime(); return Number.isFinite(t) ? t : new Date(2027, 0, 1).getTime(); };

const TEST = new URLSearchParams(location.search).has('test');
let decalageTest = 0; // ms ajoutées à l'horloge réelle en mode test
const maintenant = () => Date.now() + decalageTest;

const ETAT = {
  entre: false, assis: false, feu: true, lampe: true, train: false,
  panneauId: null, verrouilleId: null, panneauPerso: false,
  minuitFait: false, finalDebut: 0, anniversaireDernier: -1,
  qualiteAuto: 0, fpsAcc: 0, fpsN: 0, fpsTemps: 0, bouge: false, fatiguePas: 0,
};

/* ================= Audio (synthétisé, après 1er geste) ================= */
const AudioSalon = {
  ctx: null, gainFeu: null, gainTrain: null,
  init() {
    if (this.ctx || !R.son) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const master = this.ctx.createGain(); master.gain.value = 0.9; master.connect(this.ctx.destination);
      this.master = master;
      // Boucle de feu : bruit filtré, gain piloté par la distance à la cheminée.
      const tampon = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const d = tampon.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const bruit = (freq, type = 'bandpass') => {
        const src = this.ctx.createBufferSource(); src.buffer = tampon; src.loop = true;
        const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 0.8;
        const g = this.ctx.createGain(); g.gain.value = 0;
        src.connect(f); f.connect(g); g.connect(master); src.start();
        return g;
      };
      this.gainFeu = bruit(500);
      this.gainTrain = bruit(220, 'lowpass');
    } catch (e) { this.ctx = null; }
  },
  note(freq, t0, duree = 0.5, vol = 0.16) {
    if (!this.ctx || !R.son) return;
    try {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq;
      const t = this.ctx.currentTime + t0;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + duree + 0.05);
    } catch (e) {}
  },
  clic() { this.note(880, 0, 0.12, 0.08); },
  pas() {
    if (!this.ctx || !R.son) return;
    this.note(130 + Math.random() * 40, 0, 0.07, 0.045);
  },
  carillon() { [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => this.note(f, i * 0.16, 1.1, 0.14)); },
  regler(niveauFeu, niveauTrain) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.gainFeu) this.gainFeu.gain.setTargetAtTime(R.son ? niveauFeu : 0, t, 0.2);
    if (this.gainTrain) this.gainTrain.gain.setTargetAtTime(R.son ? niveauTrain : 0, t, 0.25);
  },
};

/* ================= Scène : base ================= */
const canvas = $('#scene');
let renderer, scene, camera, clock;
const contours = [];       // meshes de contour (bascule réglage)
const halos = [];          // sprites de halo (bascule qualité/réglage)
const refs = { flammes: [], braises: [], bougies: [], };
let joueur, nomSprite, chat = {}, train = {}, compte = {}, neige = {}, feux = {};
let lumiere = {}, decorEtages = [], girlande = null, etoile = {};
let playerState = { pos: new THREE.Vector3(0, 0, 3.8), yaw: 0.32, pitch: 0.32, dist: 3.5, vise: new THREE.Vector3() };
const clefs = {};
const joy = { x: 0, y: 0, actif: false, id: null };

let matToonCache = new Map();
let gradientMap;
function toon(couleur, opts = {}) {
  const key = couleur + JSON.stringify(opts);
  if (!matToonCache.has(key)) {
    matToonCache.set(key, new THREE.MeshToonMaterial({ color: couleur, gradientMap, ...opts }));
  }
  return matToonCache.get(key);
}
const basique = (couleur, opts = {}) => new THREE.MeshBasicMaterial({ color: couleur, ...opts });

function contour(mesh, ep = 1.06) {
  const c = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ color: 0x182040, side: THREE.BackSide }));
  c.scale.setScalar(ep); c.userData.contour = true; c.raycast = () => {};
  mesh.add(c); contours.push(c); return mesh;
}
function haloSprite(taille, couleur = 0xffd98a, opacite = 0.5) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(255,255,255,.45)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: couleur, transparent: true, opacity: opacite, blending: THREE.AdditiveBlending, depthWrite: false }));
  sp.scale.setScalar(taille); halos.push(sp); return sp;
}
function boite(l, h, p, materiau, x = 0, y = 0, z = 0, parent = scene) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(l, h, p), materiau);
  m.position.set(x, y, z); parent.add(m); return m;
}
function cylindre(rt, rb, h, materiau, x = 0, y = 0, z = 0, parent = scene, seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), materiau);
  m.position.set(x, y, z); parent.add(m); return m;
}
function sphere(r, materiau, x = 0, y = 0, z = 0, parent = scene, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), materiau);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m;
}
function textureCanvas(w, h, dessin) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  dessin(cv.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

/* ================= Construction du salon ================= */
function construireArchitecture() {
  const lav = toon(0x9FB0E6), creme = toon(0xFFF1DC), bois = toon(0x9a6a3f), boisF = toon(0x6e4a2b);
  // Sol parquet chêne (lames de 0,18 m dans la texture)
  const texParquet = textureCanvas(512, 512, (g) => {
    g.fillStyle = '#b98a5a'; g.fillRect(0, 0, 512, 512);
    const teintes = ['#c0925f', '#b07f4e', '#bd8c5c', '#a97848'];
    for (let i = 0; i < 8; i++) {
      g.fillStyle = teintes[i % 4]; g.fillRect(0, i * 64, 512, 62);
      g.strokeStyle = 'rgba(90,58,28,.55)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, i * 64 + 62); g.lineTo(512, i * 64 + 62); g.stroke();
      const joint = (i * 173) % 512;
      g.beginPath(); g.moveTo(joint, i * 64); g.lineTo(joint, i * 64 + 64); g.stroke();
      g.strokeStyle = 'rgba(120,82,40,.35)'; g.lineWidth = 1.5;
      for (let k = 0; k < 5; k++) {
        const yy = i * 64 + 10 + k * 12;
        g.beginPath(); g.moveTo(6, yy); g.bezierCurveTo(170, yy + 4, 340, yy - 4, 506, yy + 2); g.stroke();
      }
    }
  });
  texParquet.wrapS = texParquet.wrapT = THREE.RepeatWrapping; texParquet.repeat.set(3.3, 2.8);
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(12, 10), new THREE.MeshToonMaterial({ map: texParquet, gradientMap }));
  sol.rotation.x = -Math.PI / 2; sol.position.set(0, 0, 0); scene.add(sol);
  // Sol cuisine carrelé
  const texCarre = textureCanvas(256, 256, (g) => {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = (x + y) % 2 ? '#e8eef7' : '#9FB0E6'; g.fillRect(x * 64, y * 64, 64, 64);
      g.strokeStyle = 'rgba(255,241,220,.9)'; g.lineWidth = 3; g.strokeRect(x * 64 + 1, y * 64 + 1, 62, 62);
    }
  });
  texCarre.wrapS = texCarre.wrapT = THREE.RepeatWrapping; texCarre.repeat.set(4, 6);
  const solC = new THREE.Mesh(new THREE.PlaneGeometry(4, 6), new THREE.MeshToonMaterial({ map: texCarre, gradientMap }));
  solC.rotation.x = -Math.PI / 2; solC.position.set(8, 0.01, 2); scene.add(solC);
  // Plafond + poutres + 6 panneaux lumineux chauds
  const plafond = boite(12.5, 0.15, 10.5, creme, 0, 5.58, 0);
  plafond.material = toon(0xFFF1DC);
  [-3, 0, 3].forEach((z) => boite(12.3, 0.3, 0.38, boisF, 0, 5.28, z));
  const panneauMat = basique(0xFFF0C8);
  refs.panneaux = [];
  [-4, 0, 4].forEach((x) => [-1.5, 1.5].forEach((z) => {
    const p = boite(1.7, 0.07, 1.05, panneauMat, x, 5.44, z);
    refs.panneaux.push(p);
    boite(1.84, 0.05, 1.19, boisF, x, 5.48, z);
  }));
  // Plafond cuisine
  boite(4.5, 0.15, 6.5, creme, 8, 5.58, 2);

  // ---- Mur nord + baie vitrée (Z=-5, X -4..4, H 0..4,3)
  boite(2.25, 5.5, 0.25, lav, -4.95, 2.75, -5); boite(2.25, 5.5, 0.25, lav, 4.95, 2.75, -5);
  boite(8.4, 1.2, 0.25, lav, 0, 4.9, -5);
  boite(8.4, 0.35, 0.25, lav, 0, 0.17, -5);
  const verre = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.95),
    new THREE.MeshBasicMaterial({ color: 0xbdd8ff, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }));
  verre.position.set(0, 2.32, -5.02); scene.add(verre);
  const reflets = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, depthWrite: false });
  [[-2.2, 2.6, 0.5], [1.2, 1.7, 0.9]].forEach(([x, y, r]) => {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 3.4), reflets);
    b.position.set(x, y, -4.97); b.rotation.z = r; scene.add(b);
  });
  const noir = toon(0x232838);
  [-4, -2, 0, 2, 4].forEach((x) => boite(0.09, 3.95, 0.1, noir, x, 2.32, -4.96));
  [0.37, 2.32, 4.27].forEach((y) => boite(8.1, 0.09, 0.1, noir, 0, y, -4.96));
  boite(0.06, 0.5, 0.12, noir, 2.55, 1.2, -4.9); // poignée de la porte coulissante

  // ---- Mur sud + porte d'entrée (X=0, largeur 1,1)
  boite(5.45, 5.5, 0.25, creme, -3.28, 2.75, 5); boite(5.45, 5.5, 0.25, creme, 3.28, 2.75, 5);
  boite(1.1, 3.1, 0.25, creme, 0, 3.95, 5);
  const porte = boite(1.06, 2.36, 0.09, bois, 0, 1.18, 4.96);
  boite(0.8, 0.85, 0.04, boisF, 0, 1.65, 4.9); boite(0.8, 0.85, 0.04, boisF, 0, 0.6, 4.9);
  sphere(0.045, toon(0xFFC94A), 0.4, 1.15, 4.86, scene);
  // Couronne sur la porte
  const couronne = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.09, 12, 28), toon(0x1F8A55));
  couronne.position.set(0, 1.75, 4.84); scene.add(couronne);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    sphere(0.045, toon(i % 2 ? 0xE23B3B : 0xFFC94A), Math.cos(a) * 0.27, 1.75 + Math.sin(a) * 0.27, 4.78, scene);
  }
  // Plaque Instagram près de la porte
  const texPlaque = textureCanvas(512, 256, (g) => {
    g.fillStyle = '#6e4a2b'; g.fillRect(0, 0, 512, 256);
    g.strokeStyle = '#FFC94A'; g.lineWidth = 8; g.strokeRect(14, 14, 484, 228);
    g.fillStyle = '#FFF1DC'; g.font = 'bold 54px system-ui'; g.textAlign = 'center';
    g.fillText('Contacter Teddy', 256, 105);
    g.font = '38px system-ui'; g.fillStyle = '#FFC94A';
    g.fillText('Instagram · _teddy_flex', 256, 170);
    g.font = '30px system-ui'; g.fillStyle = '#FFF1DC'; g.fillText('✦ touchez la plaque ✦', 256, 218);
  });
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.43), new THREE.MeshBasicMaterial({ map: texPlaque }));
  plaque.position.set(1.25, 1.55, 4.86); plaque.rotation.y = Math.PI; scene.add(plaque);
  contour(plaque, 1.04);
  refs.plaque = plaque;

  // ---- Mur ouest (cheminée) et mur est avec ouverture (Z 0..3)
  boite(0.25, 5.5, 10.25, lav, -6, 2.75, 0);
  boite(0.25, 5.5, 5.1, creme, 6, 2.75, -2.5); boite(0.25, 5.5, 2.1, creme, 6, 2.75, 4.05);
  boite(0.25, 2.5, 3.1, creme, 6, 4.25, 1.5);
  // Soubassement bois 1 m
  const soub = toon(0xa97c50);
  boite(0.07, 1, 10, soub, -5.85, 0.5, 0);
  boite(12, 1, 0.07, soub, 0, 0.5, -4.85);
  boite(5.4, 1, 0.07, soub, -3.3, 0.5, 4.85); boite(5.4, 1, 0.07, soub, 3.3, 0.5, 4.85);
  boite(0.07, 1, 4.9, soub, 5.85, 0.5, -2.55); boite(0.07, 1, 1.9, soub, 5.85, 0.5, 4.05);
  // Murs cuisine
  boite(4.25, 5.5, 0.25, creme, 8, 2.75, -1.05); boite(4.25, 5.5, 0.25, lav, 8, 2.75, 5.05);
  boite(0.25, 5.5, 6.25, creme, 10, 2.75, 2);

  // Rideaux de la baie
  const texRideau = textureCanvas(128, 256, (g) => {
    g.fillStyle = '#7d8fe0'; g.fillRect(0, 0, 128, 256);
    for (let x = 0; x < 128; x += 16) { g.fillStyle = 'rgba(255,241,220,.35)'; g.fillRect(x, 0, 6, 256); g.fillStyle = 'rgba(20,27,54,.22)'; g.fillRect(x + 9, 0, 5, 256); }
  });
  texRideau.wrapS = THREE.RepeatWrapping;
  const matRideau = new THREE.MeshToonMaterial({ map: texRideau, gradientMap });
  [-3.72, 3.72].forEach((x) => {
    const r = boite(0.55, 4.1, 0.14, matRideau, x, 2.25, -4.78);
    r.rotation.y = x < 0 ? 0.12 : -0.12;
  });
  cylindre(0.035, 0.035, 8.4, toon(0x232838), 0, 4.5, -4.75).rotation.z = Math.PI / 2;

  // Tapis central
  const texTapis = textureCanvas(512, 384, (g, w, h) => {
    g.fillStyle = '#8e2f38'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#FFC94A'; g.lineWidth = 10; g.strokeRect(20, 20, w - 40, h - 40);
    g.strokeStyle = '#FFF1DC'; g.lineWidth = 4; g.strokeRect(44, 44, w - 88, h - 88);
    g.fillStyle = 'rgba(255,201,74,.85)';
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
      const cx = 90 + i * 84, cy = 80 + j * 112;
      g.save(); g.translate(cx, cy); g.rotate(Math.PI / 4); g.fillRect(-17, -17, 34, 34); g.restore();
    }
  });
  const tapis = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.5), new THREE.MeshToonMaterial({ map: texTapis, gradientMap }));
  tapis.rotation.x = -Math.PI / 2; tapis.position.set(-2.1, 0.02, 0.3); scene.add(tapis);

  construireExterieur();
}

function construireExterieur() {
  // Ciel, sol de neige, sapins et lune derrière la baie (décor provisoire soigné)
  const texCiel = textureCanvas(1024, 384, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0a1c52'); grad.addColorStop(0.6, '#1440a8'); grad.addColorStop(1, '#5f83d9');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 180; i++) { g.globalAlpha = 0.4 + Math.random() * 0.6; g.fillRect(Math.random() * w, Math.random() * h * 0.65, 2.4, 2.4); }
    g.globalAlpha = 1;
  });
  const ciel = new THREE.Mesh(new THREE.PlaneGeometry(34, 12), new THREE.MeshBasicMaterial({ map: texCiel }));
  ciel.position.set(0, 5, -16); scene.add(ciel);
  const lune = sphere(0.55, basique(0xFFF6DC), 5.5, 6.4, -13, scene);
  lune.material = basique(0xFFF6DC);
  const haloLune = haloSprite(3.2, 0xcfe0ff, 0.35); haloLune.position.set(5.5, 6.4, -12.8); scene.add(haloLune);
  const solNeige = new THREE.Mesh(new THREE.PlaneGeometry(34, 12), toon(0xe6edfb));
  solNeige.rotation.x = -Math.PI / 2; solNeige.position.set(0, -0.02, -10.5); scene.add(solNeige);
  const vertNuit = toon(0x155e3c), vertNuit2 = toon(0x1c7350), tronc = toon(0x5a3d24);
  const positions = [[-8, -9], [-5.5, -11], [-3, -8.2], [0.5, -10], [3.2, -8.6], [6, -11], [8.5, -9], [-6.8, -13], [4.8, -13.5]];
  positions.forEach(([x, z], i) => {
    const s = 0.85 + (i % 3) * 0.3;
    cylindre(0.09 * s, 0.12 * s, 0.7 * s, tronc, x, 0.35 * s, z, scene, 10);
    const mat = i % 2 ? vertNuit : vertNuit2;
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.95 * s, 1.8 * s, 14), mat); c1.position.set(x, 1.4 * s, z); scene.add(c1);
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.65 * s, 1.4 * s, 14), mat); c2.position.set(x, 2.4 * s, z); scene.add(c2);
    sphere(0.16 * s, toon(0xffffff), x, 0.35 * s, z, scene, 1.6, 0.35, 1.6);
  });
  // Neige qui tombe
  const N = 700, posArr = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { posArr[i * 3] = -9 + Math.random() * 18; posArr[i * 3 + 1] = Math.random() * 6.5; posArr[i * 3 + 2] = -12.5 + Math.random() * 7; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.07, transparent: true, opacity: 0.9 }));
  scene.add(pts);
  neige = { pts, posArr, N };
}

function construireCheminee() {
  const g = new THREE.Group(); scene.add(g);
  const texBrique = textureCanvas(256, 256, (g2) => {
    g2.fillStyle = '#d9c9ae'; g2.fillRect(0, 0, 256, 256);
    const cols = ['#b5563f', '#a94e38', '#bf6146', '#9c4833'];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) {
      g2.fillStyle = cols[(r + c) % 4];
      g2.fillRect(c * 64 + (r % 2 ? -32 : 0) + 3, r * 32 + 3, 58, 26);
    }
  });
  texBrique.wrapS = texBrique.wrapT = THREE.RepeatWrapping;
  const brique = new THREE.MeshToonMaterial({ map: texBrique, gradientMap });
  const pierre = toon(0x8f97ad);
  // Montants + linteau (profondeur 0,6 depuis le mur ouest, largeur 2,2 sur Z)
  boite(0.62, 1.32, 0.34, brique, -5.68, 0.66, 0.06, g);
  boite(0.62, 1.32, 0.34, brique, -5.68, 0.66, 1.94, g);
  boite(0.62, 0.34, 2.2, brique, -5.68, 1.2, 1.0, g);
  boite(0.09, 1.05, 1.62, toon(0x1c2030), -5.93, 0.53, 1.0, g); // fond du foyer (panneau mince, les flammes restent devant)
  boite(0.78, 0.09, 2.45, toon(0x7a5230), -5.62, 1.4, 1.0, g);   // manteau bois à 1,3 m+
  boite(1.1, 0.06, 2.4, pierre, -5.55, 0.03, 1.0, g);            // âtre
  // Bûches
  const boisB = toon(0x6e4a2b), boisC = toon(0x8a5f36);
  [[0.2, 0.9], [0.18, 1.12], [0.22, 1.0]].forEach(([r, z], i) => {
    const b = cylindre(r * 0.55, r * 0.55, 0.85, i % 2 ? boisB : boisC, -5.78, 0.14 + (i === 2 ? 0.14 : 0), z, g, 12);
    b.rotation.x = Math.PI / 2; b.rotation.y = (i - 1) * 0.18;
  });
  // Flammes (cones émissifs animés) + braises
  const colsFlamme = [0xff7a26, 0xffa63d, 0xffd23d];
  refs.flammes = [];
  [[0.88, 0.62, 0], [1.02, 0.85, 1], [1.14, 0.55, 2]].forEach(([z, h, i]) => {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.16, h, 10), basique(colsFlamme[i], { transparent: true, opacity: 0.92 }));
    f.position.set(-5.72, 0.2 + h / 2, z); g.add(f); refs.flammes.push(f);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.08, h * 0.55, 10), basique(0xffe98a, { transparent: true, opacity: 0.95 }));
    inner.position.set(-5.72, 0.22 + h * 0.28, z); g.add(inner); refs.flammes.push(inner);
  });
  refs.braises = [];
  for (let i = 0; i < 7; i++) {
    const b = sphere(0.045, basique(0xff5a26), -5.74 + Math.random() * 0.1, 0.1, 0.82 + Math.random() * 0.36, g);
    refs.braises.push(b);
  }
  const haloFeu = haloSprite(1.5, 0xff9a3d, 0.4); haloFeu.position.set(-5.55, 0.55, 1.0); g.add(haloFeu);
  // Pare-feu
  const noir = toon(0x232838);
  boite(0.04, 0.55, 0.04, noir, -5.32, 0.3, 0.3, g); boite(0.04, 0.55, 0.04, noir, -5.32, 0.3, 1.7, g);
  boite(0.03, 0.04, 1.44, noir, -5.32, 0.58, 1.0, g);
  // Chaussettes + bougies sur le manteau
  [0xE23B3B, 0x1F8A55, 0xFFC94A].forEach((c, i) => {
    const ch = boite(0.05, 0.34, 0.16, toon(c), -5.3, 1.18, 0.55 + i * 0.28, g);
    ch.rotation.x = 0.06;
    sphere(0.055, toon(0xFFF1DC), -5.3, 1.34, 0.55 + i * 0.28, g, 1, 0.5, 1.4);
  });
  [[-5.62, 0.18], [-5.62, 1.82]].forEach(([x, z]) => {
    cylindre(0.045, 0.055, 0.22, toon(0xFFF1DC), x, 1.56, z, g, 12);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.1, 8), basique(0xffc94a));
    fl.position.set(x, 1.72, z); g.add(fl); refs.bougies.push(fl);
  });
  // Lumière vacillante
  lumiere.feu = new THREE.PointLight(0xff9a40, 26, 11, 1.6);
  lumiere.feu.position.set(-5.3, 0.85, 1.0); scene.add(lumiere.feu);
  refs.groupeFeu = g;
  construireCompteARebours();
}

function construireCompteARebours() {
  // Grand anneau doré au-dessus de la cheminée (centre à 2,7 m, 1,6 × 1,6)
  compte.canvas = document.createElement('canvas'); compte.canvas.width = compte.canvas.height = 640;
  compte.ctx = compte.canvas.getContext('2d');
  compte.tex = new THREE.CanvasTexture(compte.canvas); compte.tex.colorSpace = THREE.SRGBColorSpace;
  compte.cadre = boite(0.08, 1.78, 1.78, toon(0xFFC94A), -5.86, 2.7, 1.0);
  const ecran = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6),
    new THREE.MeshBasicMaterial({ map: compte.tex, transparent: true }));
  ecran.position.set(-5.8, 2.7, 1.0); ecran.rotation.y = Math.PI / 2; scene.add(ecran);
  compte.ecran = ecran; compte.pulse = 0; compte.dernierJour = -1; compte.dernierTexte = '';
  dessinerCompte(true);
}
function dessinerCompte(force = false) {
  const g = compte.ctx; if (!g) return;
  const cible = cibleMs(), t = maintenant();
  const reste = Math.max(0, cible - t);
  const jours = Math.floor(reste / DUREE_ANIM);
  const heures = Math.floor((reste % DUREE_ANIM) / 3600000);
  const minutes = Math.floor((reste % 3600000) / 60000);
  const secondes = Math.floor((reste % 60000) / 1000);
  const cle = `${jours}|${heures}|${minutes}|${secondes}|${cible}`;
  if (!force && cle === compte.dernierTexte) return;
  if (compte.dernierJour !== -1 && jours !== compte.dernierJour && jours >= 0) compte.pulse = 1;
  compte.dernierJour = jours; compte.dernierTexte = cle;
  const debut = new Date(cible); debut.setHours(0, 0, 0, 0);
  const depart = new Date(debut); depart.setDate(1); // 1er décembre de l'année de la cible
  const prog = clamp((t - depart.getTime()) / Math.max(1, cible - depart.getTime()), 0, 1);
  compte.prog = prog;
  g.clearRect(0, 0, 640, 640);
  // Disque nuit
  g.beginPath(); g.arc(320, 320, 300, 0, Math.PI * 2);
  g.fillStyle = 'rgba(9,14,38,0.96)'; g.fill();
  // Anneau extérieur
  g.beginPath(); g.arc(320, 320, 288, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(255,201,74,.22)'; g.lineWidth = 26; g.stroke();
  g.beginPath(); g.arc(320, 320, 288, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
  g.strokeStyle = '#FFC94A'; g.lineWidth = 26; g.lineCap = 'round';
  g.shadowColor = 'rgba(255,201,74,.9)'; g.shadowBlur = 22; g.stroke(); g.shadowBlur = 0;
  // Sapins miniatures sur le disque
  g.fillStyle = '#1F8A55';
  [[108, 468], [532, 468]].forEach(([x, y]) => {
    g.beginPath(); g.moveTo(x, y - 74); g.lineTo(x - 34, y - 18); g.lineTo(x + 34, y - 18); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(x, y - 104); g.lineTo(x - 24, y - 58); g.lineTo(x + 24, y - 58); g.closePath(); g.fill();
  });
  // Textes : contour sombre puis remplissage or néon
  g.textAlign = 'center';
  const texte = (str, x, y, taille, police = '900') => {
    g.font = `${police} ${taille}px system-ui, sans-serif`;
    g.lineWidth = Math.max(6, taille / 9); g.strokeStyle = '#0a0f26'; g.lineJoin = 'round';
    g.strokeText(str, x, y);
    g.shadowColor = 'rgba(255,201,74,.85)'; g.shadowBlur = 18;
    g.fillStyle = '#FFD76A'; g.fillText(str, x, y); g.shadowBlur = 0;
  };
  if (reste <= 0) {
    texte('BONNE', 320, 300, 92); texte('ANNÉE !', 320, 402, 92);
  } else {
    texte(String(jours), 320, 338, 168);
    g.font = '800 34px system-ui'; g.fillStyle = '#FFF1DC'; g.fillText(jours > 1 ? 'JOURS' : 'JOUR', 320, 388);
    const pad = (n) => String(n).padStart(2, '0');
    texte(`${pad(heures)} : ${pad(minutes)} : ${pad(secondes)}`, 320, 472, 58, '800');
  }
  compte.tex.needsUpdate = true;
}

function construireSapin() {
  const g = new THREE.Group(); g.position.set(SAPIN.x, 0, SAPIN.z); scene.add(g);
  // Pot en bois + tronc
  cylindre(0.42, 0.52, 0.5, toon(0x8a5f36), 0, 0.25, 0, g, 18);
  const bord = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.055, 10, 24), toon(0x6e4a2b));
  bord.rotation.x = Math.PI / 2; bord.position.y = 0.5; g.add(bord);
  cylindre(0.11, 0.14, 0.8, toon(0x6e4a2b), 0, 0.75, 0, g, 12);
  // Étages généreux + masses en volume
  const verts = [0x1F8A55, 0x23965e, 0x1F8A55, 0x2aa36a];
  const etages = [[1.28, 1.5, 1.35], [1.04, 1.35, 2.05], [0.8, 1.2, 2.7], [0.56, 1.1, 3.32]];
  etages.forEach(([r, h, y], i) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 26), toon(verts[i]));
    cone.position.y = y; g.add(cone);
    sphere(r * 0.92, toon(verts[i]), 0, y - h * 0.28, 0, g, 1, 0.42, 1);
  });
  // Le rayon du feuillage à une hauteur donnée (pour poser les décorations)
  const rayonA = (y) => clamp(1.3 * (1 - (y - 0.75) / 3.15) + 0.06, 0.12, 1.38);
  // Famille 1 : guirlande lumineuse en spirale (instanciée, vague lente)
  const nbLum = 130;
  girlande = new THREE.InstancedMesh(new THREE.SphereGeometry(0.042, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), nbLum);
  girlande.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  girlande.userData.positions = [];
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < nbLum; i++) {
    const t = i / (nbLum - 1), y = 3.75 - t * 2.95, a = t * Math.PI * 9;
    const r = rayonA(y) + 0.03;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    m4.makeTranslation(x, y, z); girlande.setMatrixAt(i, m4);
    girlande.setColorAt(i, new THREE.Color(0xffc94a));
    girlande.userData.positions.push({ a, y, r });
  }
  g.add(girlande);
  // Famille 2 : boules brillantes (instanciées par couleur de matière famille)
  const nbBoules = 54;
  const boules = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 14, 12),
    new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.55, roughness: 0.28, emissive: 0x221100 }), nbBoules);
  const colsB = [0xE23B3B, 0xFFC94A, 0x0B3CF5, 0xFFF1DC];
  const matsB = [];
  for (let i = 0; i < nbBoules; i++) {
    const y = 0.95 + (i / nbBoules) * 2.75 + (Math.sin(i * 12.9898) * 0.5) * 0.12;
    const a = i * 2.39996, r = rayonA(y) - 0.02;
    m4.makeTranslation(Math.cos(a) * r, y, Math.sin(a) * r); boules.setMatrixAt(i, m4);
    boules.setColorAt(i, new THREE.Color(colsB[i % 4]));
    matsB.push(m4.clone());
  }
  boules.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  g.add(boules);
  // Famille 3 : rubans dorés (petits octaèdres)
  const rubans = new THREE.Group(); g.add(rubans);
  for (let i = 0; i < 12; i++) {
    const y = 1.1 + i * 0.22, a = i * 1.7 + 0.6, r = rayonA(y) + 0.02;
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), new THREE.MeshStandardMaterial({ color: 0xFFC94A, metalness: 0.7, roughness: 0.25, emissive: 0x332200 }));
    m.position.set(Math.cos(a) * r, y, Math.sin(a) * r); m.scale.set(1.5, 0.7, 0.7); m.rotation.y = -a; m.rotation.z = 0.5;
    rubans.add(m);
  }
  // Famille 4 : bougies / flocons blancs
  const flocons = new THREE.Group(); g.add(flocons);
  for (let i = 0; i < 12; i++) {
    const y = 1.25 + i * 0.2, a = i * 2.1 + 1.4, r = rayonA(y) + 0.01;
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), basique(0xffffff));
    m.position.set(Math.cos(a) * r, y, Math.sin(a) * r); flocons.add(m);
  }
  // Famille 5 : mini-guirlande de perles rouges (petites sphères le long d'une spirale)
  const perles = new THREE.Group(); g.add(perles);
  for (let i = 0; i < 26; i++) {
    const t = i / 25, y = 3.5 - t * 2.5, a = t * Math.PI * 7 + 0.4, r = rayonA(y) + 0.05;
    sphere(0.05, toon(0xE23B3B), Math.cos(a) * r, y, Math.sin(a) * r, perles);
  }
  decorEtages = [
    { groupe: girlande, objets: [girlande] },
    { groupe: boules, objets: [], mats: matsB, inst: boules, total: nbBoules },
    { groupe: rubans, objets: rubans.children },
    { groupe: flocons, objets: flocons.children },
    { groupe: perles, objets: perles.children },
  ];
  // Étoile (éteinte avant minuit)
  etoile.groupe = new THREE.Group(); etoile.groupe.position.y = 4.02; g.add(etoile.groupe);
  const matEtoile = new THREE.MeshBasicMaterial({ color: 0x8a6414 });
  etoile.mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.21), matEtoile);
  etoile.mesh.scale.set(1, 1.5, 0.55); etoile.mesh.rotation.z = 0.0; etoile.groupe.add(etoile.mesh);
  const matEtoile2 = new THREE.MeshBasicMaterial({ color: 0xd9a72e });
  const branche = (rot) => { const b = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 4), matEtoile2); b.position.set(Math.sin(rot) * 0.16, Math.cos(rot) * 0.16, 0); b.rotation.z = -rot; etoile.groupe.add(b); };
  [0, 1.26, 2.51, 3.77, 5.03].forEach(branche);
  etoile.halo = haloSprite(1.7, 0xFFC94A, 0); etoile.groupe.add(etoile.halo);
  etoile.lumiere = new THREE.PointLight(0xFFC94A, 0, 9, 1.4); etoile.lumiere.position.y = 0.2; etoile.groupe.add(etoile.lumiere);
  etoile.allumee = false;
  // Cadeaux au pied
  const colsCadeaux = [0xE23B3B, 0x0B3CF5, 0xFFC94A, 0x1F8A55, 0x9FB0E6, 0xFFF1DC];
  for (let i = 0; i < 7; i++) {
    const a = i * 0.95 + 0.3, d = 1.05 + (i % 3) * 0.18;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const s = 0.26 + (i % 3) * 0.07;
    const bo = boite(s, s * 0.8, s, toon(colsCadeaux[i % 6]), x, s * 0.4, z, g);
    bo.rotation.y = a + 0.4; contour(bo, 1.05);
    const rub = boite(s * 1.02, s * 0.82, s * 0.22, toon(0xFFF1DC), x, s * 0.4, z, g); rub.rotation.y = a + 0.4;
    const rub2 = boite(s * 0.22, s * 0.82, s * 1.02, toon(0xFFF1DC), x, s * 0.4, z, g); rub2.rotation.y = a + 0.4;
  }
  refs.groupeSapin = g;
  refs.rayonA = rayonA;
  appliquerDecorations();
}
function appliquerDecorations() {
  // Une famille de décorations s'ajoute chaque jour du 1er décembre à la cible.
  const cible = cibleMs();
  const debut = new Date(cible); debut.setHours(0, 0, 0, 0); debut.setDate(1);
  const joursEcoules = Math.floor((maintenant() - debut.getTime()) / DUREE_ANIM);
  const famillesVisibles = clamp(joursEcoules, 0, decorEtages.length);
  decorEtages.forEach((fam, fi) => {
    const actif = fi < famillesVisibles;
    if (fam.inst && fam.mats) {
      // Boules instanciées : ajouter progressivement, une à une, dans la famille du jour.
      const dansFamille = fi === famillesVisibles - 1 ? (joursEcoules % 1 === 0 ? 1 : 1) : 1;
      void dansFamille;
      const m4 = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
      const visibles = ETAT.minuitFait ? fam.total : Math.floor(fam.total * clamp(joursEcoules / 8, 0, 1)) + (fi < famillesVisibles ? 6 : 0);
      for (let i = 0; i < fam.total; i++) fam.inst.setMatrixAt(i, i < Math.min(fam.total, visibles) ? fam.mats[i] : zero);
      fam.inst.instanceMatrix.needsUpdate = true;
      fam.groupe.visible = true;
    } else if (fam.objets.length === 1 && fam.groupe === girlande) {
      girlande.visible = actif || ETAT.minuitFait;
    } else {
      fam.objets.forEach((o) => { o.visible = actif || ETAT.minuitFait; });
    }
  });
  refs.decorPct = Math.round((ETAT.minuitFait ? 1 : clamp(joursEcoules / Math.max(1, (cible - debut.getTime()) / DUREE_ANIM), 0, 1)) * 100);
}

function construireTrain() {
  // Circuit de rayon 1,6 autour du sapin
  const centre = new THREE.Group(); centre.position.set(SAPIN.x, 0, SAPIN.z); scene.add(centre);
  const rail = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.035, 8, 64), toon(0x4a5268));
  rail.rotation.x = Math.PI / 2; rail.position.y = 0.09; centre.add(rail);
  const traverses = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.05, 0.13), toon(0x6e4a2b), 28);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    v.set(Math.cos(a) * 1.6, 0.045, Math.sin(a) * 1.6);
    e.set(0, -a, 0); q.setFromEuler(e);
    m4.compose(v, q, sc); traverses.setMatrixAt(i, m4);
  }
  centre.add(traverses);
  // Locomotive + wagon (avant = +Z local)
  const loco = new THREE.Group();
  const corps = boite(0.3, 0.24, 0.62, toon(0xE23B3B), 0, 0.24, 0.05, loco); contour(corps, 1.06);
  boite(0.3, 0.34, 0.24, toon(0xE23B3B), 0, 0.42, -0.22, loco);
  boite(0.34, 0.06, 0.3, toon(0x232838), 0, 0.62, -0.22, loco);
  cylindre(0.055, 0.075, 0.16, toon(0x232838), 0, 0.44, 0.24, loco, 12);
  sphere(0.07, toon(0xFFC94A), 0, 0.39, 0.1, loco, 1, 0.7, 1);
  const lampeT = sphere(0.045, basique(0xffe9a8), 0, 0.3, 0.37, loco);
  [[-0.16, 0.2], [0.16, 0.2], [-0.16, -0.18], [0.16, -0.18]].forEach(([x, z]) => {
    const roue = cylindre(0.075, 0.075, 0.04, toon(0x232838), x, 0.075, z, loco, 16);
    roue.rotation.z = Math.PI / 2;
  });
  contour(lampeT, 1.2);
  scene.add(loco);
  const wagon = new THREE.Group();
  const caisse = boite(0.3, 0.26, 0.5, toon(0x1F8A55), 0, 0.26, 0, wagon); contour(caisse, 1.06);
  boite(0.2, 0.18, 0.2, toon(0xFFC94A), 0, 0.47, 0, wagon);
  [[-0.16, 0.16], [0.16, 0.16], [-0.16, -0.16], [0.16, -0.16]].forEach(([x, z]) => {
    const roue = cylindre(0.065, 0.065, 0.04, toon(0x232838), x, 0.065, z, wagon, 16);
    roue.rotation.z = Math.PI / 2;
  });
  scene.add(wagon);
  // Petit bouton physique au bord du circuit (proche du point d'interaction)
  const bouton = cylindre(0.09, 0.11, 0.1, toon(0xE23B3B), SAPIN.x + 1.15, 0.05, SAPIN.z + 1.35, scene, 18);
  contour(bouton, 1.08);
  train = { loco, wagon, angle: 0.6, vitesse: 0.55, bouton, centre };
  placerTrain(0);
}
function placerTrain(dt) {
  if (ETAT.train) train.angle += train.vitesse * dt;
  const a = train.angle;
  const pose = (groupe, ang) => {
    groupe.position.set(SAPIN.x + Math.cos(ang) * 1.6, 0.09, SAPIN.z + Math.sin(ang) * 1.6);
    const tx = -Math.sin(ang), tz = Math.cos(ang);
    groupe.rotation.y = Math.atan2(tx, tz);
  };
  pose(train.loco, a); pose(train.wagon, a - 0.42);
}

function construireChat() {
  // Panier réservé (-4,8 ; 0 ; 2,9) — le chat dort dedans, on peut le caresser.
  const g = new THREE.Group(); g.position.set(-4.8, 0, 2.9); scene.add(g);
  cylindre(0.44, 0.36, 0.26, toon(0xb08a5e), 0, 0.13, 0, g, 22);
  const rebord = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.05, 10, 26), toon(0x8a5f36));
  rebord.rotation.x = Math.PI / 2; rebord.position.y = 0.27; g.add(rebord);
  cylindre(0.39, 0.39, 0.09, toon(0xFFF1DC), 0, 0.26, 0, g, 22);
  const c = new THREE.Group(); c.position.y = 0.3; c.rotation.y = 0.7; g.add(c);
  const pelage = toon(0xd7dde8), pelageF = toon(0x9FB0E6);
  const corps = sphere(0.3, pelage, 0, 0.08, 0, c, 1.05, 0.62, 0.95); contour(corps, 1.07);
  const tete = new THREE.Group(); tete.position.set(0.12, 0.16, 0.2); c.add(tete);
  const tc = sphere(0.2, pelage, 0, 0, 0, tete); contour(tc, 1.07);
  [-0.11, 0.11].forEach((x) => {
    const oreille = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.14, 10), pelageF);
    oreille.position.set(x, 0.18, 0); oreille.rotation.z = x < 0 ? 0.25 : -0.25; tete.add(oreille); contour(oreille, 1.12);
    const inter = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.08, 8), toon(0xffb3c2));
    inter.position.set(x, 0.17, 0.045); inter.rotation.z = oreille.rotation.z; tete.add(inter);
  });
  const nez = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.04, 8), toon(0xff8fa8));
  nez.position.set(0, -0.03, 0.195); nez.rotation.x = Math.PI / 2; tete.add(nez);
  chat.yeux = [];
  [-0.075, 0.075].forEach((x) => {
    const oeil = sphere(0.032, basique(0x1c2030), x, 0.045, 0.175, tete, 1, 1.25, 0.5);
    chat.yeux.push(oeil);
  });
  // Rayures du dos
  [-0.12, 0, 0.12].forEach((x) => {
    const ray = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 8, 20, Math.PI * 0.8), pelageF);
    ray.position.set(x, 0.1, -0.02); ray.rotation.y = Math.PI / 2; ray.rotation.z = 0.4; c.add(ray);
  });
  // Queue qui remue quand il est réveillé
  chat.queue = new THREE.Group(); chat.queue.position.set(-0.26, 0.1, -0.1); c.add(chat.queue);
  const q = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 10, 22, Math.PI * 1.15), pelage);
  q.rotation.x = Math.PI / 2 - 0.35; chat.queue.add(q); contour(q, 1.08);
  sphere(0.06, pelageF, 0.1, 0.22, -0.14, chat.queue);
  // Pattes
  [[0.22, 0.22], [-0.05, 0.26]].forEach(([x, z]) => sphere(0.075, pelage, x, 0.02, z, c, 1.2, 0.55, 1));
  // « Zz » qui montent quand il dort
  chat.zzz = [];
  for (let i = 0; i < 3; i++) {
    const tex = textureCanvas(128, 128, (g2) => {
      g2.font = '900 84px system-ui'; g2.textAlign = 'center';
      g2.lineWidth = 10; g2.strokeStyle = '#0d1533'; g2.strokeText('Z', 64, 92);
      g2.fillStyle = '#9FB0E6'; g2.fillText('Z', 64, 92);
    });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0 }));
    sp.scale.setScalar(0.22 + i * 0.06); sp.position.set(-4.55, 0.8, 3.05); scene.add(sp);
    chat.zzz.push(sp);
  }
  // Cœur quand on le caresse
  const texCoeur = textureCanvas(128, 128, (g2) => {
    g2.font = '72px system-ui'; g2.textAlign = 'center';
    g2.lineWidth = 8; g2.strokeStyle = '#0d1533'; g2.strokeText('♥', 64, 92);
    g2.fillStyle = '#E23B3B'; g2.fillText('♥', 64, 92);
  });
  chat.coeur = new THREE.Sprite(new THREE.SpriteMaterial({ map: texCoeur, transparent: true, opacity: 0 }));
  chat.coeur.position.set(-4.7, 1.05, 2.9); chat.coeur.scale.setScalar(0.4); scene.add(chat.coeur);
  chat.dort = true; chat.reveilT = 0; chat.groupe = c; chat.tete = tete; chat.corps = corps;
  refs.groupeChat = g;
}

function construireMeubles() {
  // Canapé (-1,8 ; 0 ; 1,2) tourné vers la cheminée (ouest), on peut s'y asseoir
  const canape = new THREE.Group(); canape.position.set(-1.8, 0, 1.2); canape.rotation.y = -Math.PI / 2; scene.add(canape);
  const tissu = toon(0xE23B3B), tissuF = toon(0xc22e34);
  const base = boite(2.6, 0.42, 1.0, tissu, 0, 0.32, 0, canape); contour(base, 1.03);
  boite(2.6, 0.85, 0.26, tissuF, 0, 0.85, -0.38, canape);
  [-1.18, 1.18].forEach((x) => boite(0.26, 0.7, 1.0, tissu, x, 0.62, 0, canape));
  [-0.56, 0.56].forEach((x, i) => {
    const coussin = boite(1.0, 0.2, 0.72, i ? tissuF : tissu, x, 0.58, 0.08, canape);
    coussin.rotation.y = (i ? -1 : 1) * 0.04;
    const dos = boite(1.0, 0.55, 0.18, tissu, x, 0.92, -0.24, canape); dos.rotation.x = -0.18;
  });
  // Plaid + coussins décoratifs
  const plaid = boite(0.75, 0.07, 1.05, toon(0xFFF1DC), -1.18, 1.0, 0.05, canape); plaid.rotation.z = 0.08; contour(plaid, 1.04);
  const p1 = boite(0.42, 0.42, 0.14, toon(0xFFC94A), -0.75, 0.85, -0.18, canape); p1.rotation.set(-0.2, 0.3, 0.15);
  const p2 = boite(0.42, 0.42, 0.14, toon(0x1F8A55), 0.8, 0.85, -0.18, canape); p2.rotation.set(-0.2, -0.25, -0.12);
  refs.groupeCanape = canape;

  // Table basse (-3,4 ; 0 ; 1,2) : cartes et stylo
  const table = new THREE.Group(); table.position.set(-3.4, 0, 1.2); scene.add(table);
  boite(0.7, 0.06, 1.2, toon(0x8a5f36), 0, 0.45, 0, table);
  [[-0.28, -0.52], [0.28, -0.52], [-0.28, 0.52], [0.28, 0.52]].forEach(([x, z]) => boite(0.07, 0.45, 0.07, toon(0x6e4a2b), x, 0.22, z, table));
  for (let i = 0; i < 3; i++) {
    const carte = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.16), toon(0xFFF6E3));
    carte.rotation.x = -Math.PI / 2; carte.rotation.z = i * 0.5;
    carte.position.set(-0.08 + i * 0.1, 0.49 + i * 0.004, -0.25 + i * 0.18); table.add(carte);
  }
  const stylo = cylindre(0.014, 0.014, 0.18, toon(0x0B3CF5), 0.15, 0.5, 0.3, table, 8);
  stylo.rotation.z = Math.PI / 2; stylo.rotation.y = 0.5;
  cylindre(0.05, 0.04, 0.11, toon(0xE23B3B), -0.18, 0.54, 0.42, table, 14); // tasse

  // Lampe sur pied près du canapé (scène témoin) — émissive + halo
  const lampe = new THREE.Group(); lampe.position.set(-2.85, 0, 2.8); scene.add(lampe);
  cylindre(0.2, 0.24, 0.06, toon(0x232838), 0, 0.03, 0, lampe, 20);
  const tige = cylindre(0.03, 0.03, 1.45, toon(0xFFC94A), 0, 0.78, 0, lampe, 12); contour(tige, 1.1);
  refs.abatJourMat = new THREE.MeshToonMaterial({ color: 0xFFE3B0, gradientMap, emissive: 0xffb84d, emissiveIntensity: 0.85 });
  const abat = cylindre(0.24, 0.33, 0.36, refs.abatJourMat, 0, 1.58, 0, lampe, 24); contour(abat, 1.05);
  const ampoule = sphere(0.09, basique(0xFFF3D0), 0, 1.52, 0, lampe);
  lumiere.lampe = new THREE.PointLight(0xffc37a, 20, 10, 1.4);
  lumiere.lampe.position.set(-2.85, 1.55, 2.8); scene.add(lumiere.lampe);
  const halo = haloSprite(1.9, 0xffcf8a, 0.55); halo.position.set(-2.85, 1.58, 2.8); scene.add(halo);
  refs.haloLampe = halo; refs.ampoule = ampoule;
  refs.groupeLampe = lampe;

  // Étagère murale à l'est (hors passages) : boules à neige, livres, biscuits
  const etag = new THREE.Group(); etag.position.set(5.8, 0, 3.95); etag.rotation.y = -Math.PI / 2; scene.add(etag);
  const boisE = toon(0x8a5f36);
  [1.15, 1.75, 2.35].forEach((y) => boite(1.9, 0.07, 0.36, boisE, 0, y, 0, etag));
  [-0.92, 0.92].forEach((x) => boite(0.07, 1.5, 0.36, boisE, x, 1.75, 0, etag));
  const colsLivres = [0xE23B3B, 0x0B3CF5, 0x1F8A55, 0xFFC94A, 0x9FB0E6, 0xFFF1DC];
  for (let i = 0; i < 6; i++) {
    const livre = boite(0.07, 0.34 + (i % 3) * 0.04, 0.24, toon(colsLivres[i]), -0.8 + i * 0.11, 1.37, 0, etag);
    if (i === 5) livre.rotation.z = 0.18;
  }
  [-0.45, 0.35].forEach((x, i) => {
    cylindre(0.13, 0.15, 0.08, toon(0x6e4a2b), x, 1.83, 0, etag, 16);
    const globe = sphere(0.14, new THREE.MeshBasicMaterial({ color: 0xcfe4ff, transparent: true, opacity: 0.35 }), x, 2.0, 0, etag);
    globe.raycast = () => {};
    const mini = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 10), toon(i ? 0xE23B3B : 0x1F8A55));
    mini.position.set(x, 1.96, 0); etag.add(mini);
  });
  cylindre(0.11, 0.11, 0.26, toon(0xd9a066), 0.78, 1.92, 0, etag, 16); // boîte à biscuits
  sphere(0.12, toon(0xFFC94A), 0.78, 2.08, 0, etag, 1, 0.45, 1);
  sphere(0.09, toon(0xE23B3B), -0.7, 2.48, 0, etag); // jouet étoile/boule sur l'étage haut
  const singe = boite(0.2, 0.28, 0.12, toon(0xFFC94A), 0.55, 2.53, 0, etag); singe.rotation.z = 0.1;
  refs.groupeEtagere = etag;

  // Affiches encadrées (originales)
  const affiche = (texte1, texte2, c1, c2) => textureCanvas(384, 512, (g, w, h) => {
    g.fillStyle = c1; g.fillRect(0, 0, w, h);
    g.fillStyle = c2; g.beginPath();
    g.moveTo(192, 60); g.lineTo(228, 150); g.lineTo(324, 158); g.lineTo(252, 222); g.lineTo(272, 316);
    g.lineTo(192, 264); g.lineTo(112, 316); g.lineTo(132, 222); g.lineTo(60, 158); g.lineTo(156, 150); g.closePath(); g.fill();
    g.fillStyle = '#FFF1DC'; g.textAlign = 'center'; g.font = '900 52px system-ui';
    g.fillText(texte1, 192, 400); g.font = '800 34px system-ui'; g.fillText(texte2, 192, 452);
  });
  const cadreBois = toon(0x6e4a2b);
  const aff1 = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.27), new THREE.MeshBasicMaterial({ map: affiche('2027', 'BONNE ANNÉE', '#0d1533', '#FFC94A') }));
  aff1.position.set(-5.16, 3.1, -3.2); aff1.rotation.y = Math.PI / 2; scene.add(aff1);
  boite(0.06, 1.4, 1.08, cadreBois, -5.2, 3.1, -3.2);
  const aff2 = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.27), new THREE.MeshBasicMaterial({ map: affiche('MINUIT', 'AU SALON ✦ VESAL', '#8e2f38', '#FFF1DC') }));
  aff2.position.set(-3, 3.1, 4.86); aff2.rotation.y = Math.PI; scene.add(aff2);
  boite(1.08, 1.4, 0.06, cadreBois, -3, 3.1, 4.9);

  // Plantes d'angle
  [[5.35, -4.3], [-5.45, -4.35]].forEach(([x, z], i) => {
    cylindre(0.26, 0.2, 0.45, toon(i ? 0x0B3CF5 : 0xE23B3B), x, 0.22, z, scene, 16);
    sphere(0.42, toon(0x1F8A55), x, 0.85, z, scene, 1, 0.9, 1);
    sphere(0.3, toon(0x2aa36a), x + 0.25, 1.15, z + 0.1, scene);
    sphere(0.26, toon(0x23965e), x - 0.24, 1.1, z - 0.08, scene);
    for (let k = 0; k < 5; k++) sphere(0.045, toon(0xE23B3B), x + Math.sin(k * 2.4) * 0.38, 0.95 + (k % 3) * 0.18, z + Math.cos(k * 2.4) * 0.38, scene);
  });

  // Emplacements réservés (Parties 2/3) : repères discrets au sol, libres de tout volume
  const texRepere = (nom) => textureCanvas(256, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,201,74,.8)'; g.lineWidth = 4; g.setLineDash([12, 9]);
    g.strokeRect(8, 8, w - 16, h - 16);
    g.setLineDash([]); g.fillStyle = 'rgba(255,246,220,.92)'; g.font = '800 30px system-ui'; g.textAlign = 'center';
    g.fillText(nom, w / 2, h / 2 + 11);
  });
  const repere = (nom, x, z, w = 1.3, d = 0.8) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({ map: texRepere(nom), transparent: true, opacity: 0.85, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI; m.position.set(x, 0.015, z); scene.add(m);
  };
  repere('Piano — Partie 2', -3.5, 4.67, 1.7, 0.65);
  repere('Litière — Partie 2', 5.4, 4.4, 0.8, 0.6);

  construireCuisine();
}

function construireCuisine() {
  // Cuisine (X 6..10, Z -1..5) : volumes simples mais propres pour la Partie 1
  const g = new THREE.Group(); scene.add(g);
  const meuble = toon(0x2b54c9), plan = toon(0xFFF1DC), sombre = toon(0x232838);
  boite(0.72, 0.9, 3.0, meuble, 9.58, 0.45, 1.6, g);
  boite(0.8, 0.07, 3.1, plan, 9.55, 0.94, 1.6, g);
  boite(0.5, 0.04, 0.7, sombre, 9.55, 0.99, 2.2, g);                    // évier/plaque
  cylindre(0.16, 0.13, 0.22, toon(0xFFC94A), 9.5, 1.09, 1.0, g, 16);    // bouilloire
  sphere(0.09, toon(0xE23B3B), 9.5, 1.06, 2.9, g, 1, 0.75, 1);          // coupe de fruits
  sphere(0.06, toon(0xFF9A3D), 9.44, 1.12, 2.86, g); sphere(0.06, toon(0x1F8A55), 9.56, 1.12, 2.94, g);
  [0.8, 2.4].forEach((z) => {                                            // meubles hauts + poignées
    boite(0.4, 0.9, 1.3, meuble, 9.75, 2.35, z, g);
    boite(0.05, 0.05, 0.5, toon(0xFFC94A), 9.52, 2.1, z, g);
  });
  boite(0.85, 2.05, 0.8, toon(0xc7cfdd), 9.5, 1.02, -0.45, g);           // réfrigérateur
  boite(0.05, 0.5, 0.06, sombre, 9.05, 1.4, -0.2, g);
  // Îlot + tabourets
  boite(0.9, 0.92, 2.2, toon(0xFFF1DC), 8.25, 0.46, 2.0, g);
  boite(1.0, 0.07, 2.35, toon(0x8a5f36), 8.25, 0.96, 2.0, g);
  cylindre(0.13, 0.13, 0.3, toon(0xE23B3B), 8.25, 1.15, 1.5, g, 14);
  [1.3, 2.7].forEach((z) => {
    cylindre(0.22, 0.22, 0.07, toon(0x6e4a2b), 7.55, 0.62, z, g, 18);
    cylindre(0.035, 0.035, 0.6, sombre, 7.55, 0.3, z, g, 10);
  });
  // Suspension lumineuse
  cylindre(0.02, 0.02, 1.4, sombre, 8.3, 4.7, 2.0, g, 8);
  const susp = sphere(0.24, basique(0xFFE3B0), 8.3, 3.9, 2.0, g);
  const hs = haloSprite(1.8, 0xffcf8a, 0.45); hs.position.set(8.3, 3.9, 2.0); scene.add(hs);
  lumiere.cuisine = new THREE.PointLight(0xffd9a0, 16, 9, 1.4);
  lumiere.cuisine.position.set(8.3, 3.8, 2.0); scene.add(lumiere.cuisine);
  void susp;
}

/* Guirlandes animées : baie, cheminée, plafond (vague lente, sans clignotement rapide) */
function construireGuirlandes() {
  const points = [];
  // Autour de la baie vitrée (guirlande qui pend)
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, x = -4 + t * 8;
    points.push(new THREE.Vector3(x, 4.42 - Math.sin(t * Math.PI * 6) * 0.14 - 0.1, -4.8));
  }
  // Sur le manteau de la cheminée
  for (let i = 0; i <= 16; i++) {
    const t = i / 16, z = 0.05 + t * 1.9;
    points.push(new THREE.Vector3(-5.22, 1.3 - Math.sin(t * Math.PI * 3) * 0.1, z));
  }
  // Le long des poutres du plafond
  [-3, 0, 3].forEach((z) => {
    for (let i = 0; i <= 20; i++) {
      const t = i / 20, x = -5.4 + t * 10.8;
      points.push(new THREE.Vector3(x, 5.08 - Math.sin(t * Math.PI * 5) * 0.12, z + 0.24));
    }
  });
  const murs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), points.length);
  const m4 = new THREE.Matrix4();
  const cols = [new THREE.Color(0xE23B3B), new THREE.Color(0xFFC94A), new THREE.Color(0x1F8A55), new THREE.Color(0x0B3CF5)];
  points.forEach((p, i) => { m4.makeTranslation(p.x, p.y, p.z); murs.setMatrixAt(i, m4); murs.setColorAt(i, cols[i % 4]); });
  scene.add(murs);
  refs.guirlandeMurs = { mesh: murs, n: points.length, cols };
}

/* ================= Personnage (remplacé en Partie 2) ================= */
function construirePersonne() {
  const g = new THREE.Group(); scene.add(g);
  const peau = toon(0xf2c49b), cheveux = toon(0x4a3220), haut = toon(0x0B3CF5), bas = toon(0x8e2f38), chauss = toon(0xFFF1DC);
  const jambes = [];
  [-0.11, 0.11].forEach((x) => {
    const hanche = new THREE.Group(); hanche.position.set(x, 0.82, 0); g.add(hanche);
    const jambe = cylindre(0.065, 0.08, 0.74, bas, 0, -0.37, 0, hanche, 12); contour(jambe, 1.07);
    boite(0.13, 0.09, 0.26, chauss, 0, -0.78, 0.05, hanche);
    jambes.push(hanche);
  });
  const torse = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.34, 6, 16), haut);
  torse.position.y = 1.12; g.add(torse); contour(torse, 1.06);
  // Écharpe rouge : le petit signe de fête
  const echarpe = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.055, 10, 20), toon(0xE23B3B));
  echarpe.rotation.x = Math.PI / 2; echarpe.position.y = 1.46; g.add(echarpe);
  const pans = boite(0.13, 0.3, 0.04, toon(0xE23B3B), 0.1, 1.28, 0.2, g); pans.rotation.x = 0.15;
  const bras = [];
  [-0.3, 0.3].forEach((x) => {
    const epaule = new THREE.Group(); epaule.position.set(x, 1.38, 0); g.add(epaule);
    const brasM = cylindre(0.055, 0.065, 0.58, haut, 0, -0.26, 0, epaule, 12); contour(brasM, 1.07);
    sphere(0.065, peau, 0, -0.58, 0, epaule);
    bras.push(epaule);
  });
  const tete = new THREE.Group(); tete.position.y = 1.68; g.add(tete);
  const crâne = sphere(0.17, peau, 0, 0, 0, tete); contour(crâne, 1.06);
  const cap = sphere(0.175, cheveux, 0, 0.045, -0.02, tete, 1, 0.82, 1);
  cap.geometry = new THREE.SphereGeometry(0.178, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const yeux = [];
  [-0.06, 0.06].forEach((x) => { yeux.push(sphere(0.022, basique(0x1c2030), x, 0.01, 0.16, tete, 1, 1.3, 0.5)); });
  sphere(0.03, toon(0xf2a48b), 0, -0.035, 0.17, tete, 1, 0.8, 0.6);
  // Bonnet de Noël (original, simple) par-dessus les cheveux
  const bonnet = new THREE.Group(); bonnet.position.set(0.03, 0.17, -0.02); bonnet.rotation.z = -0.5; tete.add(bonnet);
  const coneB = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 16), toon(0xE23B3B));
  coneB.position.y = 0.12; bonnet.add(coneB); contour(coneB, 1.06);
  sphere(0.055, toon(0xFFF1DC), 0.1, 0.23, 0, bonnet);
  // Étiquette prénom flottante
  nomSprite = creerSpriteNom(sauvegarde.prenom || '');
  nomSprite.position.y = 2.18; g.add(nomSprite);
  joueur = { groupe: g, jambes, bras, tete, yeux, phase: 0 };
  g.position.copy(playerState.pos);
  return g;
}
function creerSpriteNom(nom) {
  const tex = textureCanvas(384, 112, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.font = '800 52px system-ui'; g.textAlign = 'center';
    g.lineWidth = 12; g.strokeStyle = 'rgba(10,15,38,.9)'; g.lineJoin = 'round';
    g.strokeText(nom, w / 2, 74);
    g.fillStyle = '#FFF1DC'; g.fillText(nom, w / 2, 74);
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(1.15, 0.34, 1); sp.visible = !!nom;
  return sp;
}
function majNomSprite() {
  const ancien = nomSprite;
  const nouveau = creerSpriteNom(sauvegarde.prenom || '');
  nouveau.position.copy(ancien.position);
  joueur.groupe.remove(ancien); joueur.groupe.add(nouveau); nomSprite = nouveau;
}

/* ================= Lumières Jour / Fête ================= */
function appliquerMode() {
  const jour = R.mode === 'jour';
  if (lumiere.amb) lumiere.amb.intensity = jour ? 1.55 : 1.05;
  if (lumiere.hemi) lumiere.hemi.intensity = jour ? 1.1 : 0.75;
  if (lumiere.soleil) { lumiere.soleil.intensity = jour ? 3.2 : 1.5; lumiere.soleil.color.set(jour ? 0xfff2d8 : 0xffd9a8); }
  if (refs.panneaux) refs.panneaux.forEach((p) => { p.material = basique(jour ? 0xFFF8E8 : 0xFFDF9E); });
  if (refs.guirlandeMurs) refs.guirlandeMurs.mesh.visible = !jour || R.qualite !== 'leger';
  scene.background = new THREE.Color(jour ? 0x9fc0e8 : 0x0a1430);
}

/* ================= Qualité ================= */
function appliquerQualite(auto = false) {
  const q = R.qualite;
  const dpr = q === 'leger' ? 1 : q === 'ultra' ? Math.min(window.devicePixelRatio || 1, 2) : Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(dpr);
  const okHalos = R.halos && q !== 'leger';
  halos.forEach((h) => { h.visible = okHalos && h !== etoile.halo ? true : h.visible; });
  halos.forEach((h) => { if (h !== etoile.halo) h.visible = okHalos; });
  if (etoile.halo) etoile.halo.visible = okHalos;
  contours.forEach((c) => { c.visible = R.contours; });
  if (neige.pts) neige.pts.visible = R.neige && q !== 'leger' ? true : R.neige;
  if (neige.pts) neige.pts.visible = R.neige;
  $('#vignette').classList.toggle('off', !R.vignette);
  if (refs.ampoule) appliquerLampe(); // le halo de la lampe suit aussi son interrupteur
  renderer.setSize(innerWidth, innerHeight);
  if (auto) toast(`Qualité ajustée automatiquement : ${q === 'leger' ? 'Léger' : q === 'moyen' ? 'Moyen' : 'Ultra'}`);
}

/* ================= Collisions (capsule simplifiée) ================= */
const collidersCercle = [
  { x: SAPIN.x, z: SAPIN.z, r: 1.42 },
  { x: -1.8, z: 0.35, r: 0.92 }, { x: -1.8, z: 1.25, r: 0.95 }, { x: -1.8, z: 2.05, r: 0.92 },
  { x: -3.4, z: 1.2, r: 0.72 },
  { x: -2.85, z: 2.8, r: 0.34 },
  { x: -4.8, z: 2.9, r: 0.58 },
  { x: 5.35, z: -4.3, r: 0.45 }, { x: -5.45, z: -4.35, r: 0.45 },
  { x: 8.25, z: 1.35, r: 0.85 }, { x: 8.25, z: 2.65, r: 0.85 },
];
function resoudreCollisions(p) {
  // Murs : salon X -5,55..5,55 / Z -4,55..4,55 ; cuisine accessible par l'ouverture Z 0..3
  p.z = clamp(p.z, -4.55, 4.55);
  if (p.x > 5.55) {
    if (p.z < -0.45 || p.z > 3.45) p.x = 5.55; else p.x = Math.min(p.x, 9.55);
  }
  p.x = Math.max(p.x, -5.55);
  // Cheminée : reculer hors du foyer
  if (p.x < -5.15 && p.z > -0.25 && p.z < 2.25) p.x = -5.15;
  // Étagère est
  if (p.x > 5.35 && p.z > 2.9 && p.z < 5.0) p.x = 5.35;
  // Comptoir cuisine
  if (p.x > 9.1 && p.z > -0.1 && p.z < 3.3) { if (p.z > 0.2 && p.z < 3.0) p.x = 9.1; }
  for (const c of collidersCercle) {
    const dx = p.x - c.x, dz = p.z - c.z, d2 = dx * dx + dz * dz;
    const rayon = c.r + 0.3;
    if (d2 < rayon * rayon && d2 > 1e-6) {
      const d = Math.sqrt(d2);
      p.x = c.x + (dx / d) * rayon; p.z = c.z + (dz / d) * rayon;
    }
  }
  p.z = clamp(p.z, -4.55, 4.55);
  p.x = clamp(p.x, -5.55, 9.55);
  if (p.x > 5.55 && (p.z < -0.45 || p.z > 3.45)) p.x = 5.55;
}

/* ================= Interactions communes (Parties 2/3) ================= */
const INTERACTIONS = [
  { id: 'sapin', nom: 'Le sapin', x: SAPIN.x, z: SAPIN.z, rayon: 1.3,
    desc: () => `Le sapin se décore un peu plus chaque jour jusqu'au 1er janvier. Décorations actuelles : environ ${refs.decorPct ?? 0} %. L'étoile s'allumera à minuit.` },
  { id: 'train', nom: 'Le petit train', x: SAPIN.x, z: SAPIN.z + 1.6, rayon: 0.35,
    desc: () => ETAT.train ? 'Le train fait le tour du sapin. Touchez le bouton pour l’arrêter.' : 'Un petit train attend près du sapin. Touchez le bouton pour le faire rouler.' },
  { id: 'cheminee', nom: 'La cheminée', x: -5.35, z: 1.0, rayon: 0.55,
    desc: () => ETAT.feu ? 'Le feu crépite doucement. Au-dessus, le compte à rebours du Nouvel An.' : 'Le feu est éteint. La braise attend une nouvelle flamme.' },
  { id: 'canape', nom: 'Le canapé', x: -1.8, z: 1.2, rayon: 0.95,
    desc: () => ETAT.assis ? 'Parfaitement installé face au feu.' : 'Un plaid, des coussins… et une très bonne vue sur la cheminée.' },
  { id: 'table', nom: 'La table basse', x: -3.4, z: 1.2, rayon: 0.55,
    desc: () => 'Des cartes, un stylo — et peut-être un vœu à écrire pour le sapin.' },
  { id: 'chat', nom: 'Le chat de Teddy', x: -4.8, z: 2.9, rayon: 0.45,
    desc: () => chat.dort ? 'Il dort dans son panier, tout près du canapé. Approchez doucement…' : 'Il vous regarde, la queue qui remue. Encore un caresse ?' },
  { id: 'lampe', nom: 'La lampe', x: -2.85, z: 2.8, rayon: 0.3,
    desc: () => ETAT.lampe ? 'Une lumière chaude qui rend le coin très douillet.' : 'La lampe est éteinte, le salon reste éclairé par le feu.' },
  { id: 'porte', nom: 'Contacter Teddy', x: 1.25, z: 4.6, rayon: 0.35,
    desc: () => 'La plaque près de la porte ouvre l’Instagram de Teddy dans un nouvel onglet.' },
  { id: 'baie', nom: 'La baie vitrée', x: 0, z: -4.7, rayon: 0.3,
    desc: () => 'Dehors, la neige tombe sur les sapins. À minuit, le ciel s’illuminera de feux d’artifice.' },
  { id: 'etagere', nom: 'L’étagère aux trésors', x: 5.55, z: 3.95, rayon: 0.35,
    desc: () => 'Boules à neige, livres colorés et la boîte à biscuits de Teddy.' },
  { id: 'cuisine', nom: 'La cuisine', x: 8.6, z: 2.0, rayon: 1.0,
    desc: () => 'La cuisine de Teddy (espace réservé : elle sera aménagée dans la Partie 2).' },
];
const LIBELLES = {
  sapin: () => ETAT.minuitFait ? '✨ Revoir le final' : '🎄 Voir mes vœux',
  train: () => ETAT.train ? '⏹ Arrêter le train' : '▶ Faire rouler le train',
  cheminee: () => ETAT.feu ? '🔥 Éteindre le feu' : '🔥 Allumer le feu',
  canape: () => ETAT.assis ? '🧍 Se lever' : '🛋 S’asseoir',
  table: () => '✍️ Écrire un vœu',
  chat: () => '🤍 Caresser le chat',
  lampe: () => ETAT.lampe ? '💡 Éteindre la lampe' : '💡 Allumer la lampe',
  porte: () => '📸 Ouvrir Instagram',
  baie: () => R.mode === 'fete' ? '☀️ Passer en mode Jour' : '🎉 Passer en mode Fête',
  etagere: () => '📚 Regarder de plus près',
  cuisine: () => '👩‍🍳 Voir la cuisine (Partie 2)',
};
function distanceEffective(it, p) {
  return Math.hypot(p.x - it.x, p.z - it.z) - (it.rayon || 0);
}
function regarde(it, p, avant) {
  if (!avant || avant.lengthSq() < 0.001) return true;
  const dx = it.x - p.x, dz = it.z - p.z, d = Math.hypot(dx, dz);
  if (d < 0.4) return true;
  return (dx / d) * avant.x + (dz / d) * avant.z > 0.05;
}
let horlogeProximite = 0;
function majProximite(dt, avant) {
  if (!ETAT.entre || ETAT.assis) return;
  horlogeProximite -= dt;
  if (horlogeProximite > 0) return;
  horlogeProximite = 0.15;
  const p = joueur.groupe.position;
  // Verrouillage : ne pas rouvrir le même panneau tant qu'on n'est pas reparti à > 1,7 m effectifs.
  if (ETAT.verrouilleId) {
    const it = INTERACTIONS.find((i) => i.id === ETAT.verrouilleId);
    if (it && distanceEffective(it, p) > 1.7) ETAT.verrouilleId = null;
  }
  if (ETAT.panneauPerso) return;
  // Fermeture automatique au-delà de 1,7 m
  if (ETAT.panneauId) {
    const it = INTERACTIONS.find((i) => i.id === ETAT.panneauId);
    if (it && (distanceEffective(it, p) > 1.7 || !regarde(it, p, avant))) {
      fermerPanneau(false);
      if (it) ETAT.verrouilleId = it.id;
    }
    return;
  }
  let meilleur = null, meilleureDist = Infinity;
  for (const it of INTERACTIONS) {
    if (it.id === ETAT.verrouilleId) continue;
    // Le train est aussi près du sapin : on garde le plus proche regardé.
    const d = distanceEffective(it, p);
    if (d < 1.2 && d < meilleureDist && regarde(it, p, avant)) { meilleur = it; meilleureDist = d; }
  }
  const indice = $('#indice');
  if (meilleur) {
    ouvrirPanneauInteraction(meilleur);
    indice.hidden = true;
  } else {
    // Aide discrète pour les objets un peu plus loin
    let proche = null, pd = Infinity;
    for (const it of INTERACTIONS) {
      if (it.id === ETAT.verrouilleId) continue;
      const d = distanceEffective(it, p);
      if (d < 2.1 && d < pd && regarde(it, p, avant)) { proche = it; pd = d; }
    }
    if (proche) {
      indice.innerHTML = `Approchez-vous : <b>${proche.nom}</b>`;
      indice.hidden = false;
    } else indice.hidden = true;
  }
}
function ouvrirPanneauInteraction(it) {
  ETAT.panneauId = it.id; ETAT.panneauPerso = false;
  const panneau = $('#panneau');
  panneau.innerHTML = `
    <button class="ferme" type="button" id="p-ferme" aria-label="Fermer (croix)">✕</button>
    <h2>${it.nom}</h2><p class="desc">${it.desc()}</p>
    <button class="action" type="button" id="p-action">${LIBELLES[it.id]()}</button>`;
  panneau.hidden = false;
  $('#p-ferme').addEventListener('click', () => fermerPanneau(true));
  $('#p-action').addEventListener('click', () => agir(it.id));
}
function fermerPanneau(verrouiller) {
  const panneau = $('#panneau');
  if (verrouiller && ETAT.panneauId) ETAT.verrouilleId = ETAT.panneauId;
  panneau.hidden = true; panneau.innerHTML = '';
  ETAT.panneauId = null; ETAT.panneauPerso = false;
}
function ouvrirPanneauPerso(html) {
  ETAT.panneauId = null; // un panneau personnel remplace le panneau d'interaction en cours
  ETAT.panneauPerso = true;
  const panneau = $('#panneau');
  panneau.innerHTML = html; panneau.hidden = false;
  $('#indice').hidden = true;
}
function agir(id) {
  AudioSalon.init(); AudioSalon.clic();
  if (id === 'sapin') {
    if (ETAT.minuitFait) { fermerPanneau(true); demarrerFinal(true); }
    else ouvrirVoeux();
    return;
  }
  if (id === 'train') {
    ETAT.train = !ETAT.train;
    if (train.bouton) train.bouton.position.y = ETAT.train ? 0.02 : 0.05;
    toast(ETAT.train ? 'Le train roule autour du sapin 🚂' : 'Le train s’arrête.');
  } else if (id === 'cheminee') {
    ETAT.feu = !ETAT.feu;
    if (refs.groupeFeu) refs.groupeFeu.visible = ETAT.feu;
    if (lumiere.feu) lumiere.feu.visible = ETAT.feu;
    toast(ETAT.feu ? 'Le feu reprend doucement.' : 'Le feu s’éteint, la braise reste chaude.');
  } else if (id === 'canape') {
    basculerAssis();
  } else if (id === 'table') {
    ouvrirFormulaireVoeu(null);
    return;
  } else if (id === 'chat') {
    caresserChat();
  } else if (id === 'lampe') {
    ETAT.lampe = !ETAT.lampe;
    appliquerLampe();
    toast(ETAT.lampe ? 'La lampe s’allume.' : 'La lampe s’éteint.');
  } else if (id === 'porte') {
    window.open(URL_INSTA, '_blank', 'noopener');
    toast('Instagram de Teddy — nouvel onglet.');
    return;
  } else if (id === 'baie') {
    R.mode = R.mode === 'fete' ? 'jour' : 'fete'; sauver(); appliquerMode();
    toast(R.mode === 'jour' ? 'Mode Jour : le salon baigne de lumière.' : 'Mode Fête : guirlandes et lumière chaude.');
  } else if (id === 'etagere') {
    toast('Boule à neige, livres et biscuits — rien ne manque !');
    return;
  } else if (id === 'cuisine') {
    toast('La cuisine prendra vie dans la Partie 2.');
    return;
  }
  // Rafraîchir le libellé du panneau resté ouvert
  const it = INTERACTIONS.find((i) => i.id === ETAT.panneauId);
  if (it && ETAT.panneauId === id) ouvrirPanneauInteraction(it);
}
function appliquerLampe() {
  if (refs.abatJourMat) {
    refs.abatJourMat.emissiveIntensity = ETAT.lampe ? 0.85 : 0;
    refs.abatJourMat.color.set(ETAT.lampe ? 0xFFE3B0 : 0xcfc4ae);
  }
  if (lumiere.lampe) lumiere.lampe.visible = ETAT.lampe;
  if (refs.haloLampe) refs.haloLampe.visible = ETAT.lampe && R.halos && R.qualite !== 'leger';
  if (refs.ampoule) refs.ampoule.material = basique(ETAT.lampe ? 0xFFF3D0 : 0x8a8578);
}
function basculerAssis() {
  const g = joueur.groupe;
  if (!ETAT.assis) {
    ETAT.assis = true;
    ETAT.posAvantAssis = g.position.clone();
    g.position.set(-1.55, 0.52, 1.2);
    g.rotation.y = -Math.PI / 2; // face à la cheminée (ouest)
    joueur.jambes.forEach((j) => { j.rotation.x = -1.35; });
    joueur.bras.forEach((b) => { b.rotation.x = -0.35; });
    toast('Installé face au feu. Rond ou Carré pour se lever.');
  } else {
    ETAT.assis = false;
    g.position.copy(ETAT.posAvantAssis || new THREE.Vector3(-0.8, 0, 1.2));
    g.position.y = 0;
    joueur.jambes.forEach((j) => { j.rotation.x = 0; });
    joueur.bras.forEach((b) => { b.rotation.x = 0; });
    fermerPanneau(true);
  }
}
function caresserChat() {
  chat.dort = false; chat.reveilT = clock.elapsedTime;
  if (chat.coeur) chat.coeur.material.opacity = 1;
  jouerCarillonDoux();
  toast('Le chat ronronne… et réclame encore une caresse.');
}
function jouerCarillonDoux() { AudioSalon.note(784, 0, 0.4, 0.1); AudioSalon.note(1046.5, 0.12, 0.5, 0.08); }

/* ================= Vœux (localStorage versionné, emplacements sur le sapin) ================= */
const COULEURS_VOEUX = ['#E23B3B', '#0B3CF5', '#1F8A55', '#FFC94A', '#9FB0E6', '#FFF1DC'];
const emplacementsVoeux = [];
function preparerEmplacementsVoeux() {
  emplacementsVoeux.length = 0;
  for (let i = 0; i < 26; i++) {
    const y = 0.95 + (i / 25) * 2.55, a = i * 2.39996 + 0.7;
    emplacementsVoeux.push({ y, a, occupe: false });
  }
  sauvegarde.voeux.forEach((v) => {
    if (v.slot >= 0 && v.slot < emplacementsVoeux.length) emplacementsVoeux[v.slot].occupe = true;
  });
}
function carteMesh(v) {
  const coul = v.couleur || '#E23B3B';
  const tex = textureCanvas(320, 210, (g, w, h) => {
    g.fillStyle = coul; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 18); g.fill();
    g.strokeStyle = 'rgba(255,241,220,.85)'; g.lineWidth = 5; g.stroke();
    g.fillStyle = '#FFC94A'; g.font = '34px system-ui'; g.textAlign = 'center';
    g.fillText('✦', w / 2, 46);
    g.fillStyle = coul === '#FFF1DC' || coul === '#FFC94A' ? '#141b36' : '#FFF6E3';
    g.font = '700 27px system-ui';
    const mots = (v.texte || '').split(/\s+/); let ligne = '', yy = 92;
    for (const mot of mots) {
      const essai = ligne ? ligne + ' ' + mot : mot;
      if (g.measureText(essai).width > w - 44 && ligne) { g.fillText(ligne, w / 2, yy); yy += 34; ligne = mot; }
      else ligne = essai;
      if (yy > h - 24) break;
    }
    if (ligne && yy <= h - 20) g.fillText(ligne, w / 2, yy);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.25), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  m.userData.voeuId = v.id;
  contour(m, 1.05);
  return m;
}
const cartesEnVol = [];
function placerCarteVoeu(v, animer = false) {
  if (!refs.groupeSapin || !refs.rayonA) return null;
  const slot = emplacementsVoeux[v.slot]; if (!slot) return null;
  const mesh = carteMesh(v);
  const r = refs.rayonA(slot.y) + 0.09;
  const cible = new THREE.Vector3(Math.cos(slot.a) * r, slot.y, Math.sin(slot.a) * r);
  // Orientation : face vers l'extérieur du sapin
  const exterieur = new THREE.Vector3(SAPIN.x + Math.cos(slot.a) * 4, slot.y + 0.25, SAPIN.z + Math.sin(slot.a) * 4);
  if (animer) {
    mesh.position.set(0.4, 1.0, 2.6); // départ près de la table basse (coordonnées locales du sapin)
    refs.groupeSapin.parent.attach(mesh);
    mesh.position.set(SAPIN.x + 0.4, 1.0, SAPIN.z + 2.6);
    const monde = cible.clone(); monde.x += SAPIN.x; monde.z += SAPIN.z;
    cartesEnVol.push({ mesh, de: mesh.position.clone(), vers: monde, exterieur, t: 0 });
  } else {
    mesh.position.copy(cible);
    refs.groupeSapin.add(mesh);
    mesh.lookAt(exterieur);
  }
  v._mesh = mesh;
  return mesh;
}
function retirerCarte(v) {
  if (v._mesh) { v._mesh.parent && v._mesh.parent.remove(v._mesh); v._mesh = null; }
}
function sauverVoeux() { sauver(); }
function ouvrirVoeux() {
  const liste = sauvegarde.voeux;
  const items = liste.length ? liste.map((v) => `
    <div class="voeu-item">
      <span style="width:16px;height:16px;border-radius:50%;background:${v.couleur};flex:none;margin-top:3px;border:1px solid #fff3"></span>
      <p>« ${echapper(v.texte)} »</p>
      <button type="button" data-edit="${v.id}" aria-label="Modifier">✎</button>
      <button type="button" class="suppr" data-suppr="${v.id}" aria-label="Supprimer">🗑</button>
    </div>`).join('') : '<p class="vide">Aucun vœu pour le moment. Écrivez-en un à la table basse — il s’accrochera au sapin.</p>';
  ouvrirPanneauPerso(`
    <button class="ferme" type="button" id="p-ferme" aria-label="Fermer">✕</button>
    <h2>Mes vœux au sapin</h2>
    <p class="desc">Vos vœux (${liste.length}/26 emplacements) restent sur cet appareil, même après fermeture du site.</p>
    ${items}
    <button class="action" type="button" id="v-nouveau">✍️ Écrire un nouveau vœu</button>`);
  $('#p-ferme').addEventListener('click', () => fermerPanneau(true));
  $('#v-nouveau').addEventListener('click', () => ouvrirFormulaireVoeu(null));
  document.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
    const v = sauvegarde.voeux.find((x) => x.id === b.dataset.edit);
    if (v) ouvrirFormulaireVoeu(v);
  }));
  document.querySelectorAll('[data-suppr]').forEach((b) => b.addEventListener('click', () => {
    const i = sauvegarde.voeux.findIndex((x) => x.id === b.dataset.suppr);
    if (i >= 0) {
      const v = sauvegarde.voeux[i];
      if (emplacementsVoeux[v.slot]) emplacementsVoeux[v.slot].occupe = false;
      retirerCarte(v);
      sauvegarde.voeux.splice(i, 1); sauverVoeux();
      toast('Vœu supprimé du sapin.');
      ouvrirVoeux();
    }
  }));
}
function echapper(s) { return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function ouvrirFormulaireVoeu(v) {
  const edition = !!v;
  const coulDefaut = v ? v.couleur : COULEURS_VOEUX[0];
  ouvrirPanneauPerso(`
    <button class="ferme" type="button" id="p-ferme" aria-label="Fermer">✕</button>
    <h2>${edition ? 'Modifier mon vœu' : 'Écrire un vœu'}</h2>
    <p class="desc">140 caractères maximum. ${edition ? 'Il restera accroché au même endroit du sapin.' : 'Je le porte et je l’accroche à un emplacement libre du sapin.'}</p>
    <label for="v-texte">Mon vœu</label>
    <textarea id="v-texte" maxlength="140" rows="3" placeholder="Ex. Que 2027 soit douce et pleine de rires…">${edition ? echapper(v.texte) : ''}</textarea>
    <p class="compte"><span id="v-nb">0</span>/140</p>
    <label>La couleur de la carte</label>
    <div class="couleurs" id="v-couleurs">
      ${COULEURS_VOEUX.map((c) => `<button type="button" data-coul="${c}" class="${c === coulDefaut ? 'choisi' : ''}" style="background:${c}" aria-label="Couleur ${c}"></button>`).join('')}
    </div>
    <div class="ligne-btn">
      <button type="button" id="v-annuler">← Retour</button>
      <button type="button" id="v-save" class="actif" style="flex:1">${edition ? 'Enregistrer' : '✦ Accrocher au sapin'}</button>
    </div>`);
  let coulChoisie = coulDefaut;
  const zone = $('#v-texte'), nb = $('#v-nb');
  const majCompte = () => { nb.textContent = zone.value.length; };
  zone.addEventListener('input', majCompte); majCompte();
  document.querySelectorAll('#v-couleurs button').forEach((b) => b.addEventListener('click', () => {
    coulChoisie = b.dataset.coul;
    document.querySelectorAll('#v-couleurs button').forEach((x) => x.classList.toggle('choisi', x === b));
  }));
  $('#p-ferme').addEventListener('click', () => fermerPanneau(true));
  $('#v-annuler').addEventListener('click', () => ouvrirVoeux());
  $('#v-save').addEventListener('click', () => {
    const texte = zone.value.trim();
    if (!texte) { toast('Écris d’abord ton vœu.'); zone.focus(); return; }
    AudioSalon.clic();
    if (edition) {
      v.texte = texte; v.couleur = coulChoisie;
      const ancienne = v._mesh;
      retirerCarte(v);
      if (ancienne) {/* mesh déjà retiré */}
      placerCarteVoeu(v, false);
      sauverVoeux();
      toast('Vœu mis à jour sur le sapin.');
    } else {
      const slot = emplacementsVoeux.findIndex((s) => !s.occupe);
      if (slot < 0) { toast('Le sapin est plein de vœux ! Supprimez-en un pour en écrire un autre.'); return; }
      emplacementsVoeux[slot].occupe = true;
      const nv = { id: 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), texte, couleur: coulChoisie, slot, date: new Date().toISOString() };
      sauvegarde.voeux.push(nv); sauverVoeux();
      placerCarteVoeu(nv, true);
      toast('Ton vœu s’envole vers le sapin…');
    }
    ouvrirVoeux();
  });
  setTimeout(() => zone.focus(), 60);
}

/* ================= Réglages & mémoire ================= */
function ouvrirReglages() {
  const q = R.qualite;
  ouvrirPanneauPerso(`
    <button class="ferme" type="button" id="p-ferme" aria-label="Fermer">✕</button>
    <h2>Réglages</h2>
    <p class="desc">Tout est enregistré sur cet appareil. Objectif : le 1<sup>er</sup> janvier 2027 à minuit, heure locale.</p>
    <label>Ambiance du salon</label>
    <div class="ligne-btn">
      <button type="button" id="r-fete" class="${R.mode === 'fete' ? 'actif' : ''}">🎉 Fête (soir)</button>
      <button type="button" id="r-jour" class="${R.mode === 'jour' ? 'actif' : ''}">☀️ Jour</button>
    </div>
    <label>Qualité graphique</label>
    <div class="ligne-btn">
      <button type="button" data-q="leger" class="q-btn ${q === 'leger' ? 'actif' : ''}">Léger</button>
      <button type="button" data-q="moyen" class="q-btn ${q === 'moyen' ? 'actif' : ''}">Moyen</button>
      <button type="button" data-q="ultra" class="q-btn ${q === 'ultra' ? 'actif' : ''}">Ultra</button>
    </div>
    <p class="compte">Léger garde le cel shading et les contours, sans halos. La qualité baisse seule si les images ralentissent.</p>
    <label class="check"><input type="checkbox" id="r-son" ${R.son ? 'checked' : ''}> Sons du salon (feu, pas, train, final)</label>
    <label class="check"><input type="checkbox" id="r-halos" ${R.halos ? 'checked' : ''}> Halos lumineux (lampes, guirlandes, étoile)</label>
    <label class="check"><input type="checkbox" id="r-contours" ${R.contours ? 'checked' : ''}> Contours façon dessin animé</label>
    <label class="check"><input type="checkbox" id="r-vignette" ${R.vignette ? 'checked' : ''}> Vignette douce (effet objectif léger)</label>
    <label class="check"><input type="checkbox" id="r-neige" ${R.neige ? 'checked' : ''}> Neige derrière la baie</label>
    <label class="check"><input type="checkbox" id="r-mini" ${R.masqueMini ? 'checked' : ''}> Masquer le petit compte à rebours</label>
    <label for="r-sens">Sensibilité de la caméra <span class="range-note" id="r-sens-val">${R.sensibilite}</span></label>
    <input type="range" id="r-sens" min="0.4" max="2" step="0.1" value="${R.sensibilite}">
    <label for="r-cible">Date cible du compte à rebours</label>
    <input type="datetime-local" id="r-cible" value="${R.cible}">
    <button class="action" type="button" id="r-final" style="margin-top:12px">✨ Revoir / simuler le final de minuit</button>
    <label>Mémoire de l’appareil</label>
    <div class="ligne-btn">
      <button type="button" id="r-export">⬇ Exporter</button>
      <button type="button" id="r-import">⬆ Importer</button>
      <input type="file" id="r-fichier" accept="application/json,.json" hidden>
      <button type="button" id="r-efface" class="danger">Tout effacer</button>
    </div>
    <p class="compte">Prénom, réglages et vœux · version ${CLE}</p>`);
  $('#p-ferme').addEventListener('click', () => fermerPanneau(true));
  $('#r-fete').addEventListener('click', () => { R.mode = 'fete'; sauver(); appliquerMode(); ouvrirReglages(); });
  $('#r-jour').addEventListener('click', () => { R.mode = 'jour'; sauver(); appliquerMode(); ouvrirReglages(); });
  document.querySelectorAll('.q-btn').forEach((b) => b.addEventListener('click', () => {
    R.qualite = b.dataset.q; sauver(); appliquerQualite(); ouvrirReglages();
    toast(`Qualité : ${b.textContent}`);
  }));
  $('#r-son').addEventListener('change', (e) => { R.son = e.target.checked; sauver(); if (R.son) AudioSalon.init(); });
  $('#r-halos').addEventListener('change', (e) => { R.halos = e.target.checked; sauver(); appliquerQualite(); appliquerLampe(); if (etoile.halo) etoile.halo.material.opacity = etoile.allumee ? 0.75 : 0; });
  $('#r-contours').addEventListener('change', (e) => { R.contours = e.target.checked; sauver(); appliquerQualite(); });
  $('#r-vignette').addEventListener('change', (e) => { R.vignette = e.target.checked; sauver(); appliquerQualite(); });
  $('#r-neige').addEventListener('change', (e) => { R.neige = e.target.checked; sauver(); appliquerQualite(); });
  $('#r-mini').addEventListener('change', (e) => { R.masqueMini = e.target.checked; sauver(); appliquerMini(); });
  $('#r-sens').addEventListener('input', (e) => { R.sensibilite = parseFloat(e.target.value); $('#r-sens-val').textContent = R.sensibilite.toFixed(1); sauver(); });
  $('#r-cible').addEventListener('change', (e) => {
    if (e.target.value) { R.cible = e.target.value; sauver(); ETAT.minuitFait = false; majEtoile(false); appliquerDecorations(); dessinerCompte(true); toast('Nouvelle date cible enregistrée.'); }
  });
  $('#r-final').addEventListener('click', () => { fermerPanneau(true); demarrerFinal(true); });
  $('#r-export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ ...sauvegarde, exporteLe: new Date().toISOString() }, (k, v) => (k === '_mesh' ? undefined : v), 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'vesal-minuit-au-salon-sauvegarde.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Sauvegarde téléchargée.');
  });
  $('#r-import').addEventListener('click', () => $('#r-fichier').click());
  $('#r-fichier').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data || typeof data !== 'object') throw new Error('format');
      sauvegarde.voeux.forEach(retirerCarte);
      sauvegarde = { prenom: data.prenom || '', reglages: { ...reglagesDefaut, ...(data.reglages || {}) }, voeux: Array.isArray(data.voeux) ? data.voeux : [] };
      Object.assign(R, sauvegarde.reglages);
      sauver(); preparerEmplacementsVoeux();
      sauvegarde.voeux.forEach((v) => placerCarteVoeu(v, false));
      appliquerMode(); appliquerQualite(); appliquerMini(); majNomSprite();
      toast('Sauvegarde importée.');
      ouvrirReglages();
    } catch (err) { toast('Ce fichier ne ressemble pas à une sauvegarde VESAL.'); }
  });
  $('#r-efface').addEventListener('click', (e) => {
    if (e.target.dataset.confirm) {
      sauvegarde.voeux.forEach(retirerCarte);
      sauvegarde = { prenom: sauvegarde.prenom, reglages: { ...reglagesDefaut }, voeux: [] };
      R = sauvegarde.reglages;
      sauver(); preparerEmplacementsVoeux();
      appliquerMode(); appliquerQualite(); appliquerMini();
      dessinerCompte(true);
      toast('Mémoire effacée (vœux et réglages).');
      ouvrirReglages();
    } else {
      e.target.dataset.confirm = '1'; e.target.textContent = 'Confirmer ? Tout effacer';
      setTimeout(() => { e.target.dataset.confirm = ''; e.target.textContent = 'Tout effacer'; }, 4000);
    }
  });
}
function appliquerMini() {
  $('#mini').hidden = R.masqueMini;
  $('#mini-show').hidden = !R.masqueMini;
}

/* ================= Final de minuit ================= */
function majEtoile(allumee) {
  etoile.allumee = allumee;
  if (etoile.mesh) etoile.mesh.material.color.set(allumee ? 0xFFC94A : 0x8a6414);
  if (etoile.lumiere) etoile.lumiere.intensity = allumee ? 30 : 0;
  if (etoile.halo) { etoile.halo.material.opacity = allumee ? 0.75 : 0; etoile.halo.visible = allumee && R.halos && R.qualite !== 'leger'; }
  if (lumiere.amb) lumiere.amb.intensity = R.mode === 'jour' ? 1.55 : 1.05;
}
function demarrerFinal(manuel = false) {
  if (ETAT.finalEnCours) return;
  ETAT.finalEnCours = true; ETAT.finalDebut = clock ? clock.elapsedTime : 0;
  ETAT.minuitFait = true;
  AudioSalon.init(); AudioSalon.carillon();
  toast(manuel ? '✨ Le final commence…' : '✨ Minuit ! Bonne année 2027 !');
  document.querySelectorAll('#confetti i').forEach((el) => el.remove());
  confettis();
  appliquerDecorations();
  setTimeout(() => { majEtoile(true); }, 2000);
  setTimeout(() => {
    const a = $('#annonce'); a.hidden = false;
    ETAT.finalEnCours = false;
  }, 2600);
}
function confettis() {
  const boiteC = $('#confetti');
  const cols = ['#E23B3B', '#FFC94A', '#1F8A55', '#0B3CF5', '#FFF1DC', '#9FB0E6'];
  for (let i = 0; i < 90; i++) {
    const el = document.createElement('i');
    el.style.left = Math.random() * 100 + 'vw';
    el.style.background = cols[i % cols.length];
    el.style.setProperty('--d', (5.5 + Math.random() * 4) + 's');
    el.style.setProperty('--del', (Math.random() * 2.2) + 's');
    el.style.setProperty('--tour', (360 + Math.random() * 720) + 'deg');
    if (i % 3 === 0) el.style.borderRadius = '50%';
    boiteC.appendChild(el);
  }
  setTimeout(() => boiteC.querySelectorAll('i').forEach((el) => el.remove()), 11000);
}
function construireFeuxArtifice() {
  const N = 600;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3 + 1] = -999; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.14, vertexColors: true, transparent: true, opacity: 1, depthWrite: false }));
  pts.frustumCulled = false;
  scene.add(pts);
  feux = { pts, pos, col, N, vel: new Float32Array(N * 3), vie: new Float32Array(N), curseur: 0, prochain: 0 };
}
const COLS_FEUX = [[1, 0.79, 0.29], [0.89, 0.23, 0.23], [0.04, 0.24, 0.96], [1, 1, 1], [0.12, 0.54, 0.33]];
function bouquetFeuArtifice() {
  if (!feux.pts) return;
  const cx = -3 + Math.random() * 6, cy = 4 + Math.random() * 2.4, cz = -9 - Math.random() * 2.5;
  const c = COLS_FEUX[Math.floor(Math.random() * COLS_FEUX.length)];
  for (let k = 0; k < 70; k++) {
    const i = feux.curseur; feux.curseur = (feux.curseur + 1) % feux.N;
    const theta = Math.random() * Math.PI * 2, phi = Math.acos(2 * Math.random() - 1), sp = 1.2 + Math.random() * 1.8;
    feux.pos[i * 3] = cx; feux.pos[i * 3 + 1] = cy; feux.pos[i * 3 + 2] = cz;
    feux.vel[i * 3] = Math.sin(phi) * Math.cos(theta) * sp;
    feux.vel[i * 3 + 1] = Math.cos(phi) * sp + 0.6;
    feux.vel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * sp * 0.4;
    feux.col[i * 3] = c[0]; feux.col[i * 3 + 1] = c[1]; feux.col[i * 3 + 2] = c[2];
    feux.vie[i] = 1.4 + Math.random() * 0.9;
  }
  feux.pts.geometry.attributes.color.needsUpdate = true;
}

/* ================= Déplacement & caméra ================= */
const avantJoueur = new THREE.Vector3(0, 0, -1);
function vecteurEntree() {
  let x = 0, z = 0;
  if (clefs.KeyW || clefs.ArrowUp) z += 1;
  if (clefs.KeyS || clefs.ArrowDown) z -= 1;
  if (clefs.KeyA || clefs.ArrowLeft) x -= 1;
  if (clefs.KeyD || clefs.ArrowRight) x += 1;
  x += joy.x; z += -joy.y;
  const l = Math.hypot(x, z);
  if (l > 1) { x /= l; z /= l; }
  return { x, z, l: Math.min(1, l) };
}
function majJoueur(dt, t) {
  const g = joueur.groupe;
  if (!ETAT.entre || ETAT.assis) { animerPersonnage(dt, t, 0); return; }
  const saisieEnCours = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
  const e = saisieEnCours ? { x: 0, z: 0, l: 0 } : vecteurEntree();
  const court = clefs.ShiftLeft || clefs.ShiftRight || ETAT.rondMaintenu;
  const vitesse = court ? 4.6 : 2.5;
  const mouv = e.l > 0.05;
  ETAT.bouge = mouv;
  if (mouv) {
    const yaw = playerState.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const dx = (fx * e.z + rx * e.x), dz = (fz * e.z + rz * e.x);
    const dl = Math.hypot(dx, dz) || 1;
    g.position.x += (dx / dl) * vitesse * dt * Math.max(0.25, e.l);
    g.position.z += (dz / dl) * vitesse * dt * Math.max(0.25, e.l);
    avantJoueur.set(dx / dl, 0, dz / dl);
    const cibleRot = Math.atan2(dx / dl, dz / dl);
    let diff = cibleRot - g.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    g.rotation.y += diff * Math.min(1, dt * 10);
    joueur.phase += dt * (court ? 13 : 9);
    ETAT.fatiguePas += vitesse * dt * e.l;
    if (ETAT.fatiguePas > 1.7) { ETAT.fatiguePas = 0; AudioSalon.pas(); }
  }
  resoudreCollisions(g.position);
  animerPersonnage(dt, t, mouv ? 1 : 0);
}
function animerPersonnage(dt, t, mouv) {
  const j = joueur;
  const bal = mouv ? Math.sin(j.phase) * 0.55 : Math.sin(t * 1.6) * 0.04;
  j.jambes[0].rotation.x = ETAT.assis ? -1.35 : bal;
  j.jambes[1].rotation.x = ETAT.assis ? -1.35 : -bal;
  j.bras[0].rotation.x = ETAT.assis ? -0.35 : -bal * 0.8;
  j.bras[1].rotation.x = ETAT.assis ? -0.35 : bal * 0.8;
  j.groupe.position.y = ETAT.assis ? 0.52 : (mouv ? Math.abs(Math.sin(j.phase)) * 0.05 : Math.sin(t * 1.6) * 0.012);
  const cligne = (t % 3.9) < 0.12 ? 0.12 : 1;
  j.yeux.forEach((o) => { o.scale.y = 1.3 * cligne; });
  j.tete.rotation.y = Math.sin(t * 0.5) * (mouv ? 0.04 : 0.1);
  void dt;
}
function majCamera(dt) {
  const g = joueur.groupe;
  const cible = playerState.vise.set(g.position.x, g.position.y + 1.55, g.position.z);
  const yaw = playerState.yaw, pitch = clamp(playerState.pitch, -0.15, 1.15);
  const d = playerState.dist;
  const desire = new THREE.Vector3(
    cible.x + Math.sin(yaw) * Math.cos(pitch) * d,
    cible.y + Math.sin(pitch) * d,
    cible.z + Math.cos(yaw) * Math.cos(pitch) * d);
  // La caméra ne traverse jamais un mur : on la borne au volume de la maison.
  desire.x = clamp(desire.x, -5.75, 9.75);
  desire.y = clamp(desire.y, 0.45, 5.25);
  desire.z = clamp(desire.z, -4.8, 4.82);
  if (desire.x > 5.8 && (cible.x <= 5.8)) desire.x = 5.8;
  camera.position.lerp(desire, 1 - Math.pow(0.0001, dt)); // transition douce (~0,6 s)
  camera.lookAt(cible);
}

/* ================= Animations du décor ================= */
function majDecor(dt, t) {
  // Feu vacillant
  if (ETAT.feu && refs.flammes) {
    refs.flammes.forEach((f, i) => {
      f.scale.y = 1 + Math.sin(t * 9 + i * 1.7) * 0.16 + Math.sin(t * 17 + i) * 0.08;
      f.scale.x = f.scale.z = 1 + Math.sin(t * 11 + i * 2.3) * 0.1;
      f.rotation.z = Math.sin(t * 5 + i) * 0.07;
    });
    refs.braises.forEach((b, i) => { b.material.color.setHSL(0.045, 0.95, 0.45 + Math.sin(t * 3 + i * 1.9) * 0.12); });
    if (lumiere.feu) lumiere.feu.intensity = 24 + Math.sin(t * 9) * 3 + Math.sin(t * 23) * 2;
  }
  if (refs.bougies) refs.bougies.forEach((b, i) => { b.scale.y = 1 + Math.sin(t * 13 + i * 2) * 0.18; });
  // Guirlandes murs : vague de couleurs lente, sans clignotement rapide
  if (refs.guirlandeMurs && refs.guirlandeMurs.mesh.visible) {
    const { mesh, n, cols } = refs.guirlandeMurs;
    for (let i = 0; i < n; i += 2) {
      const c = cols[(i + Math.floor(t * 1.2)) % cols.length];
      mesh.setColorAt(i, c); if (i + 1 < n) mesh.setColorAt(i + 1, c);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  // Guirlande du sapin
  if (refs.groupeSapin && girlande && girlande.visible && girlande.userData.positions) {
    const pos = girlande.userData.positions;
    const cols = [new THREE.Color(0xFFC94A), new THREE.Color(0xE23B3B), new THREE.Color(0xFFF1DC), new THREE.Color(0x2aa36a)];
    for (let i = 0; i < pos.length; i++) girlande.setColorAt(i, cols[(i + Math.floor(t * 1.6)) % cols.length]);
    if (girlande.instanceColor) girlande.instanceColor.needsUpdate = true;
  }
  // Train
  if (train.loco) placerTrain(dt);
  // Chat : respiration, clignements, queue, Zz
  if (chat.corps) {
    const dort = chat.dort;
    chat.corps.scale.set(1.05, 0.62 + Math.sin(t * 1.8) * 0.03, 0.95);
    const cligne = dort || (t % 4.3) < 0.14;
    chat.yeux.forEach((o) => { o.scale.y = cligne ? 0.18 : 1.25; });
    chat.queue.rotation.y = dort ? Math.sin(t * 0.8) * 0.08 : Math.sin(t * 3.2) * 0.35;
    chat.tete.rotation.z = dort ? Math.sin(t * 1.8) * 0.03 : Math.max(0, Math.sin(t * 2.2)) * 0.08;
    chat.zzz.forEach((sp, i) => {
      const phase = ((t * 0.22) + i / 3) % 1;
      sp.position.set(-4.55 + phase * 0.25, 0.75 + phase * 0.75, 3.05 - phase * 0.1);
      sp.material.opacity = dort ? Math.sin(phase * Math.PI) * 0.95 : Math.max(0, sp.material.opacity - dt * 2);
      sp.scale.setScalar((0.2 + i * 0.05) * (0.7 + phase * 0.6));
    });
    if (chat.coeur && chat.coeur.material.opacity > 0) {
      chat.coeur.material.opacity = Math.max(0, chat.coeur.material.opacity - dt * 0.7);
      chat.coeur.position.y = 1.05 + Math.sin(t * 4) * 0.05;
    }
    if (!chat.dort && t - chat.reveilT > 9) chat.dort = true;
  }
  // Neige
  if (neige.pts && neige.pts.visible) {
    const a = neige.posArr;
    for (let i = 0; i < neige.N; i++) {
      a[i * 3 + 1] -= dt * (0.35 + (i % 5) * 0.06);
      a[i * 3] += Math.sin(t * 0.9 + i) * dt * 0.12;
      if (a[i * 3 + 1] < 0) { a[i * 3 + 1] = 6.3; a[i * 3] = -9 + Math.random() * 18; }
    }
    neige.pts.geometry.attributes.position.needsUpdate = true;
  }
  // Compte à rebours : pulse au changement de jour
  if (compte.pulse > 0 && compte.ecran) {
    compte.pulse = Math.max(0, compte.pulse - dt * 1.6);
    const s = 1 + Math.sin(compte.pulse * Math.PI) * 0.06;
    compte.ecran.scale.setScalar(s);
  }
  // Cartes de vœux en vol vers le sapin
  for (let i = cartesEnVol.length - 1; i >= 0; i--) {
    const c = cartesEnVol[i];
    c.t += dt / 1.1;
    const k = clamp(c.t, 0, 1), ease = 1 - Math.pow(1 - k, 3);
    c.mesh.position.lerpVectors(c.de, c.vers, ease);
    c.mesh.position.y += Math.sin(k * Math.PI) * 0.5;
    c.mesh.rotation.y += dt * 6 * (1 - k);
    if (k >= 1) {
      c.mesh.position.copy(c.vers);
      c.mesh.rotation.set(0, 0, 0);
      refs.groupeSapin.add(c.mesh);
      c.mesh.position.copy(c.vers).sub(new THREE.Vector3(SAPIN.x, 0, SAPIN.z));
      c.mesh.lookAt(c.exterieur);
      cartesEnVol.splice(i, 1);
      AudioSalon.note(1046.5, 0, 0.3, 0.07);
    }
  }
  // Feux d'artifice du final
  if (feux.pts) {
    if (ETAT.finalEnCours || ETAT.minuitFait) {
      feux.prochain -= dt;
      if (feux.prochain <= 0) { bouquetFeuArtifice(); feux.prochain = 1.1 + Math.random() * 0.8; }
    }
    let bouge = false;
    for (let i = 0; i < feux.N; i++) {
      if (feux.vie[i] <= 0) continue;
      bouge = true;
      feux.vie[i] -= dt;
      feux.vel[i * 3 + 1] -= dt * 1.1;
      feux.pos[i * 3] += feux.vel[i * 3] * dt;
      feux.pos[i * 3 + 1] += feux.vel[i * 3 + 1] * dt;
      feux.pos[i * 3 + 2] += feux.vel[i * 3 + 2] * dt;
      if (feux.vie[i] <= 0) feux.pos[i * 3 + 1] = -999;
    }
    if (bouge) feux.pts.geometry.attributes.position.needsUpdate = true;
  }
  // Étoile : halo qui respire une fois allumée
  if (etoile.allumee && etoile.halo) etoile.halo.material.opacity = (R.halos && R.qualite !== 'leger') ? 0.65 + Math.sin(t * 2) * 0.12 : 0;
  // Sons d'ambiance selon la distance
  const p = joueur?.groupe.position;
  if (p && AudioSalon.ctx) {
    const dFeu = Math.hypot(p.x + 5.5, p.z - 1.0);
    AudioSalon.regler(ETAT.feu ? clamp(0.16 * (1 - dFeu / 7), 0, 0.16) : 0, ETAT.train ? 0.05 : 0);
  }
}

/* ================= Boucle principale ================= */
let derniereMajCompte = 0;
function boucle() {
  requestAnimationFrame(boucle);
  const dt = Math.min(clock.getDelta(), 0.05); // exact même après une veille (on recalcule depuis l'horloge)
  const t = clock.elapsedTime;
  majJoueur(dt, t);
  majCamera(dt);
  majDecor(dt, t);
  const avant = avantJoueur;
  majProximite(dt, avant);
  // Compte à rebours : recalculé depuis l'horloge réelle 4 fois par seconde
  if (t - derniereMajCompte > 0.25) {
    derniereMajCompte = t;
    dessinerCompte();
    majMini();
    const reste = cibleMs() - maintenant();
    if (reste <= 0 && !ETAT.minuitFait && ETAT.entre) demarrerFinal(false);
    if (reste <= 0 && !ETAT.minuitFait && !ETAT.entre) { ETAT.minuitFait = true; majEtoile(true); appliquerDecorations(); }
  }
  // Final : baisse de lumière 2 s au début
  if (ETAT.finalEnCours && lumiere.amb) {
    const depuis = t - ETAT.finalDebut;
    const base = R.mode === 'jour' ? 1.55 : 1.05;
    lumiere.amb.intensity = depuis < 2 ? base * (1 - (depuis / 2) * 0.75) : base;
    if (depuis >= 2 && !etoile.allumee) majEtoile(true);
    if (depuis >= 1.9 && depuis < 2.2) $('#flash').style.opacity = '0';
  }
  // Qualité automatique : baisse si les FPS chutent durablement
  ETAT.fpsAcc += dt; ETAT.fpsN++; ETAT.fpsTemps += dt;
  if (ETAT.fpsTemps > 4) {
    const fps = ETAT.fpsN / Math.max(ETAT.fpsAcc, 0.001);
    ETAT.fpsAcc = 0; ETAT.fpsN = 0; ETAT.fpsTemps = 0;
    if (fps < 27 && ETAT.qualiteAuto < 2) {
      ETAT.qualiteAuto++;
      if (R.qualite === 'ultra') { R.qualite = 'moyen'; appliquerQualite(true); }
      else if (R.qualite === 'moyen') { R.qualite = 'leger'; appliquerQualite(true); }
    }
  }
  renderer.render(scene, camera);
}
function majMini() {
  const reste = Math.max(0, cibleMs() - maintenant());
  const j = Math.floor(reste / DUREE_ANIM);
  const h = Math.floor((reste % DUREE_ANIM) / 3600000);
  const m = Math.floor((reste % 3600000) / 60000);
  const s = Math.floor((reste % 60000) / 1000);
  const texte = reste <= 0 ? '🎉 Bonne année 2027' : `J-${j} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  $('#mini').textContent = texte;
  $('#mini-show').textContent = '⏳ ' + texte;
  const entreeReste = $('#entree-reste');
  if (entreeReste) entreeReste.textContent = reste <= 0 ? '🎉 C’est l’heure : bonne année 2027 !' : `Plus que J-${j} avant le 1er janvier 2027 ✨`;
}

/* ================= Interface : toast ================= */
let toastTimer = null;
function toast(message) {
  const el = $('#toast');
  el.textContent = message; el.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('visible'), 3200);
}

/* ================= Contrôles ================= */
function brancherControles() {
  // Clavier
  addEventListener('keydown', (e) => {
    clefs[e.code] = true;
    if (!ETAT.entre) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
    const saisie = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
    if (e.code === 'KeyE' && !saisie) boutonCarre();
    if ((e.code === 'Enter' || e.code === 'Space') && !saisie) boutonCroix();
    if ((e.code === 'Escape' || e.code === 'KeyC') && !saisie) boutonRond();
    if ((e.code === 'KeyI' || e.code === 'Tab') && !saisie) ouvrirVoeux();
    if (e.code === 'KeyP') ouvrirReglages();
  });
  addEventListener('keyup', (e) => { clefs[e.code] = false; });
  addEventListener('blur', () => { for (const k in clefs) clefs[k] = false; ETAT.rondMaintenu = false; });

  // Boutons losange (Croix / Carré / Rond / Triangle)
  document.querySelectorAll('#losange button').forEach((b) => {
    const type = b.dataset.b;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); b.classList.add('pousse');
      if (type === 'croix') boutonCroix();
      else if (type === 'carre') boutonCarre();
      else if (type === 'triangle') { AudioSalon.init(); ouvrirVoeux(); }
      else if (type === 'rond') { ETAT.rondMaintenu = true; }
    });
    const relache = () => { b.classList.remove('pousse'); if (type === 'rond') ETAT.rondMaintenu = false; };
    b.addEventListener('pointerup', relache);
    b.addEventListener('pointerleave', relache);
    b.addEventListener('pointercancel', relache);
  });

  // Joystick tactile (et souris)
  const stick = $('#joystick'), knob = stick.querySelector('i');
  const majStick = (e) => {
    const r = stick.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const max = r.width / 2 - 12, d = Math.hypot(dx, dy);
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    joy.x = dx / max; joy.y = dy / max;
  };
  stick.addEventListener('pointerdown', (e) => {
    e.preventDefault(); joy.actif = true; joy.id = e.pointerId;
    stick.setPointerCapture(e.pointerId); AudioSalon.init(); majStick(e);
  });
  stick.addEventListener('pointermove', (e) => { if (joy.actif && e.pointerId === joy.id) majStick(e); });
  const finStick = (e) => {
    if (e.pointerId !== joy.id) return;
    joy.actif = false; joy.id = null; joy.x = 0; joy.y = 0;
    knob.style.transform = 'translate(-50%,-50%)';
  };
  stick.addEventListener('pointerup', finStick);
  stick.addEventListener('pointercancel', finStick);

  // Regarder autour : glisser sur la scène (souris ou doigt), molette / pincement pour zoomer
  const pointeurs = new Map();
  let dernierPinch = 0;
  canvas.addEventListener('pointerdown', (e) => {
    pointeurs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture(e.pointerId);
    AudioSalon.init();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointeurs.has(e.pointerId)) return;
    const prev = pointeurs.get(e.pointerId);
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    pointeurs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointeurs.size === 2) {
      const pts = [...pointeurs.values()];
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (dernierPinch) playerState.dist = clamp(playerState.dist - (d - dernierPinch) * 0.01, 2, 5);
      dernierPinch = d;
      return;
    }
    dernierPinch = 0;
    playerState.yaw -= dx * 0.005 * R.sensibilite;
    playerState.pitch = clamp(playerState.pitch + dy * 0.004 * R.sensibilite, -0.15, 1.15);
  });
  const finPointeur = (e) => { pointeurs.delete(e.pointerId); dernierPinch = 0; };
  canvas.addEventListener('pointerup', finPointeur);
  canvas.addEventListener('pointercancel', finPointeur);
  canvas.addEventListener('wheel', (e) => {
    playerState.dist = clamp(playerState.dist + Math.sign(e.deltaY) * 0.35, 2, 5);
  }, { passive: true });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('visibilitychange', () => { /* la boucle est limitée en dt : aucun saut à la reprise */ });
}
function boutonCroix() {
  AudioSalon.init(); AudioSalon.clic();
  if (!$('#panneau').hidden) { fermerPanneau(true); return; }
  if (!$('#annonce').hidden) { $('#annonce').hidden = true; }
}
function boutonCarre() {
  AudioSalon.init();
  if (ETAT.panneauPerso) return; // un formulaire (vœu, réglages) est ouvert : Carré ne doit rien déclencher derrière
  if (ETAT.assis) { basculerAssis(); return; }
  if (ETAT.panneauId) { agir(ETAT.panneauId); return; }
  // Cherche la chose la plus proche pour l'utiliser directement
  const p = joueur.groupe.position;
  let meilleur = null, bd = Infinity;
  for (const it of INTERACTIONS) {
    const d = distanceEffective(it, p);
    if (d < bd && d < 2.2) { meilleur = it; bd = d; }
  }
  if (meilleur) agir(meilleur.id);
}
function boutonRond() {
  if (ETAT.assis) { basculerAssis(); return; }
  if (!$('#panneau').hidden) fermerPanneau(true);
}

/* ================= Démarrage ================= */
const prochainFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
async function progressivement(pct, texte) {
  const barre = $('#barre'), fill = barre.querySelector('i');
  fill.style.width = pct + '%'; barre.setAttribute('aria-valuenow', pct);
  if (texte) $('#etat').textContent = texte;
  await prochainFrame();
}
async function demarrer() {
  try {
    await progressivement(8, 'Ouverture du salon…');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping; // couleurs anime franches, blancs non brûlés
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a1430);
    camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 80); // grand angle 70°
    clock = new THREE.Clock();
    // Rampe de cel shading : 4 niveaux, jamais de noir pur
    const ramp = new Uint8Array([110, 165, 215, 255]);
    gradientMap = new THREE.DataTexture(ramp, ramp.length, 1, THREE.RedFormat);
    gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter;
    gradientMap.generateMipmaps = false; gradientMap.needsUpdate = true;

    await progressivement(22, 'Pose du parquet et des murs lavande…');
    construireArchitecture();
    await progressivement(38, 'Allumage de la cheminée…');
    construireCheminee();
    await progressivement(52, 'Habillage du sapin…');
    construireSapin();
    await progressivement(64, 'Le train prend ses rails…');
    construireTrain();
    construireGuirlandes();
    await progressivement(78, 'Le chat trouve son panier…');
    construireChat();
    construireMeubles();
    construireFeuxArtifice();
    await progressivement(90, 'Réveil du petit personnage…');
    construirePersonne();
    preparerEmplacementsVoeux();
    sauvegarde.voeux.forEach((v) => placerCarteVoeu(v, false));

    // Lumières d'ambiance : très lisible, aucun coin noir
    lumiere.amb = new THREE.AmbientLight(0xFFF1DC, 1.05); scene.add(lumiere.amb);
    lumiere.hemi = new THREE.HemisphereLight(0xdce8ff, 0x8a6a4a, 0.75); scene.add(lumiere.hemi);
    lumiere.soleil = new THREE.DirectionalLight(0xffd9a8, 1.5);
    lumiere.soleil.position.set(3, 6, -8); scene.add(lumiere.soleil);
    const douceur = new THREE.DirectionalLight(0xFFF1DC, 0.5);
    douceur.position.set(-4, 5, 6); scene.add(douceur);

    appliquerMode();
    appliquerQualite();
    appliquerLampe();
    appliquerMini();
    brancherControles();
    addEventListener('resize', () => {
      camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
    });
    if (sauvegarde.prenom) $('#prenom').value = sauvegarde.prenom;
    if (TEST) $('#testbar').hidden = false;
    majCamera(10); // place prolongée pour la première image
    camera.position.set(
      playerState.vise.x + Math.sin(playerState.yaw) * 3.3,
      2.6,
      playerState.vise.z + Math.cos(playerState.yaw) * 3.3);
    camera.lookAt(SAPIN.x, 1.6, SAPIN.z);
    boucle();
    await progressivement(100, 'Le salon est prêt ✨');
    const bouton = $('#b-entrer');
    bouton.disabled = false;
    bouton.addEventListener('click', entrer);
    dessinerCompte(true); majMini();
    if (maintenant() >= cibleMs()) { ETAT.minuitFait = true; majEtoile(true); appliquerDecorations(); }
  } catch (err) {
    console.error(err);
    $('#etat').textContent = 'Oups — ce navigateur n’arrive pas à afficher la 3D (WebGL). Essayez un navigateur récent.';
    $('#etat').style.color = '#ffb3b3';
  }
}
function entrer(e) {
  if (e) e.preventDefault();
  if (ETAT.entre || !joueur) return; // scène pas encore prête, ou déjà entré
  const nom = $('#prenom').value.trim().slice(0, 16);
  if (!nom) { $('#prenom').focus(); return; }
  sauvegarde.prenom = nom; sauver();
  ETAT.entre = true;
  AudioSalon.init();
  if (AudioSalon.ctx && AudioSalon.ctx.state === 'suspended') AudioSalon.ctx.resume();
  majNomSprite();
  $('#entree').classList.add('partie');
  $('#hud').hidden = false;
  setTimeout(() => { $('#entree').style.display = 'none'; }, 650);
  // Face au nord, vers le sapin : petite introduction de caméra
  playerState.yaw = 0.32;
  const g = joueur.groupe;
  avantJoueur.set(-Math.sin(playerState.yaw), 0, -Math.cos(playerState.yaw));
  g.rotation.y = Math.atan2(avantJoueur.x, avantJoueur.z);
  jouerCarillonDoux();
  setTimeout(() => toast(`Bienvenue, ${nom} — approchez-vous du sapin, du chat ou du feu.`), 500);
}

/* Boutons d'interface */
$('#f-entree').addEventListener('submit', entrer);
$('#mini').addEventListener('click', () => { R.masqueMini = true; sauver(); appliquerMini(); toast('Petit compte masqué — touchez ⏳ pour le revoir.'); });
$('#mini-show').addEventListener('click', () => { R.masqueMini = false; sauver(); appliquerMini(); });
$('#b-reglages').addEventListener('click', () => { AudioSalon.init(); ouvrirReglages(); });
$('#annonce-fermer').addEventListener('click', () => { $('#annonce').hidden = true; });
if (TEST) {
  $('#test-moins15').addEventListener('click', () => {
    decalageTest = cibleMs() - Date.now() - 15000;
    ETAT.minuitFait = false; majEtoile(false); appliquerDecorations(); dessinerCompte(true);
    toast('Mode test : 15 secondes avant minuit.');
  });
  $('#test-minuit').addEventListener('click', () => {
    decalageTest = cibleMs() - Date.now() + 1000;
    dessinerCompte(true); majMini();
    demarrerFinal(true);
  });
  $('#test-reel').addEventListener('click', () => {
    decalageTest = 0;
    if (maintenant() < cibleMs()) { ETAT.minuitFait = false; majEtoile(false); }
    appliquerDecorations(); dessinerCompte(true);
    toast('Retour à l’heure réelle.');
  });
}
demarrer();
