import * as THREE from '../vendor/three.module.min.js';
import { LOGO_PATHS, LOGO_COLORS } from './logoPaths.js';

/** PRNG déterministe (mulberry32) pour que le décor soit identique à chaque visite. */
export function createRandom(seed = 4217) {
  let s = seed >>> 0;
  return () => {
    s += 0x6D2B79F5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finishTexture(canvas, { repeat = [1, 1], srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = 4;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ------------------------------------------------------------------ */
/* CHAUME / PAILLE (toits des paillotes)                               */
/* ------------------------------------------------------------------ */
function drawThatch() {
  const rand = createRandom(101);
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8D6B3B';
  ctx.fillRect(0, 0, 512, 512);

  // Strates horizontales de paillés superposés
  for (let row = 0; row < 14; row++) {
    const y0 = row * 38 - 12;
    const grad = ctx.createLinearGradient(0, y0, 0, y0 + 46);
    grad.addColorStop(0, '#B78E52');
    grad.addColorStop(0.75, '#A68047');
    grad.addColorStop(1, '#644923');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, 512, 46);
  }

  // Milliers de tiges de paille fines
  const palette = ['#CBA468', '#B38A4D', '#D6B77D', '#7A592E', '#9C753E', '#E3C78F', '#634721'];
  ctx.lineCap = 'round';
  for (let i = 0; i < 3600; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const len = 18 + rand() * 48;
    const slant = (rand() - 0.5) * 14;
    ctx.strokeStyle = palette[Math.floor(rand() * palette.length)];
    ctx.lineWidth = 0.8 + rand() * 1.7;
    ctx.globalAlpha = 0.55 + rand() * 0.45;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + slant, y + len);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Relief en niveaux de gris pour bumpMap
  const b = makeCanvas(256, 256);
  const bctx = b.getContext('2d');
  bctx.fillStyle = '#555';
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const v = Math.floor(90 + rand() * 150);
    bctx.strokeStyle = `rgb(${v},${v},${v})`;
    bctx.lineWidth = 1 + rand() * 1.6;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + (rand() - 0.5) * 6, y + 12 + rand() * 24);
    bctx.stroke();
  }
  return { map: c, bump: b };
}

/* ------------------------------------------------------------------ */
/* BOIS (poutres, planches de tables)                                  */
/* ------------------------------------------------------------------ */
function drawWood(base = '#9E6D3C', dark = '#6B4420', light = '#C4925A', seed = 202) {
  const rand = createRandom(seed);
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 340; i++) {
    const y = rand() * 512;
    ctx.strokeStyle = rand() > 0.45 ? dark : light;
    ctx.globalAlpha = 0.12 + rand() * 0.28;
    ctx.lineWidth = 0.8 + rand() * 3.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) {
      ctx.lineTo(x, y + Math.sin(x * 0.018 + i) * 4 + (rand() - 0.5) * 2.5);
    }
    ctx.stroke();
  }
  // Quelques nœuds de bois
  for (let k = 0; k < 9; k++) {
    const x = rand() * 512;
    const y = rand() * 512;
    for (let r = 14; r > 2; r -= 2.2) {
      ctx.strokeStyle = dark;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.7, r * 0.65, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  return c;
}

/** Dessus d'une table en tranche de bois brut : cernes concentriques organiques. */
function drawWoodSlabTop() {
  const rand = createRandom(77);
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(256, 256, 10, 256, 256, 260);
  g.addColorStop(0, '#E4C28A');
  g.addColorStop(0.6, '#D5AE74');
  g.addColorStop(1, '#B5884E');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 1; i <= 46; i++) {
    const r = i * 5.5;
    ctx.strokeStyle = i % 3 === 0 ? '#9E7038' : '#BA8C52';
    ctx.globalAlpha = 0.35 + rand() * 0.25;
    ctx.lineWidth = 1 + rand() * 1.4;
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.08) {
      const wobble = Math.sin(a * 3 + i) * 2.4 + Math.cos(a * 7) * 1.4;
      const x = 256 + Math.cos(a) * (r + wobble);
      const y = 256 + Math.sin(a) * (r + wobble) * 0.96;
      if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return c;
}

/* ------------------------------------------------------------------ */
/* BAMBOU (poteaux entiers et lattes)                                  */
/* ------------------------------------------------------------------ */
function drawBambooPole(baseA, baseB, nodeCol, hiCol) {
  const rand = createRandom(303);
  const c = makeCanvas(256, 512);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, baseA);
  g.addColorStop(0.35, baseB);
  g.addColorStop(0.65, baseB);
  g.addColorStop(1, baseA);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 512);

  // Fibres verticales fines
  for (let i = 0; i < 260; i++) {
    const x = rand() * 256;
    ctx.strokeStyle = rand() > 0.5 ? baseA : baseB;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (rand() - 0.5) * 2, 512);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Nœuds du bambou (répétés tous les 128px)
  for (let y = 64; y < 512; y += 128) {
    ctx.fillStyle = nodeCol;
    ctx.fillRect(0, y - 3, 256, 6);
    ctx.fillStyle = hiCol;
    ctx.globalAlpha = 0.7;
    ctx.fillRect(0, y + 3, 256, 3);
    ctx.fillStyle = nodeCol;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(0, y - 8, 256, 3);
    ctx.globalAlpha = 1;
  }
  return c;
}

function drawBambooSlats() {
  const rand = createRandom(404);
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3B2A18';
  ctx.fillRect(0, 0, 512, 512);
  let x = 0;
  while (x < 512) {
    const w = 9 + Math.floor(rand() * 5);
    const tone = 0.8 + rand() * 0.4;
    const r = Math.min(255, Math.round(170 * tone));
    const g = Math.min(255, Math.round(133 * tone));
    const b = Math.min(255, Math.round(74 * tone));
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(x, 0, w - 2, 512);
    ctx.fillStyle = 'rgba(255,236,180,0.18)';
    ctx.fillRect(x + 1, 0, 2, 512);
    ctx.fillStyle = 'rgba(40,22,8,0.35)';
    ctx.fillRect(x + w - 5, 0, 3, 512);
    for (let ny = 50 + rand() * 40; ny < 512; ny += 110) {
      ctx.fillStyle = 'rgba(60,38,15,0.55)';
      ctx.fillRect(x, ny, w - 2, 2.5);
    }
    x += w;
  }
  return c;
}

/* ------------------------------------------------------------------ */
/* FRESQUE BAMBOUS (salon aux banquettes rouges — photo 7)             */
/* ------------------------------------------------------------------ */
function drawBambooMural() {
  const rand = createRandom(505);
  const c = makeCanvas(1024, 512);
  const ctx = c.getContext('2d');

  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#D7E58B');
  sky.addColorStop(0.5, '#A7CE6C');
  sky.addColorStop(1, '#5E9C49');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 512);

  // Rayons de lumière douce à travers le bambou
  ctx.save();
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = 'rgba(246,255,205,0.12)';
    const sx = 60 + i * 130;
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx + 90, 0);
    ctx.lineTo(sx - 140, 512);
    ctx.lineTo(sx - 250, 512);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 3 profondeurs de tiges de bambou (loin -> proche)
  const layers = [
    { count: 34, wMin: 6, wMax: 13, colors: ['#98C46E', '#8BBD64', '#AAD27D'], alpha: 0.65 },
    { count: 22, wMin: 13, wMax: 23, colors: ['#5E9E4B', '#6BA956', '#4D8E40'], alpha: 0.85 },
    { count: 13, wMin: 22, wMax: 36, colors: ['#2F7336', '#28652F', '#3E8540'], alpha: 1 },
  ];

  layers.forEach((layer, li) => {
    ctx.save();
    ctx.globalAlpha = layer.alpha;
    for (let i = 0; i < layer.count; i++) {
      const xBase = (i / layer.count) * 1100 + rand() * 40 - 40;
      const w = layer.wMin + rand() * (layer.wMax - layer.wMin);
      const lean = (rand() - 0.5) * 120;
      ctx.strokeStyle = layer.colors[Math.floor(rand() * layer.colors.length)];
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(xBase, 512);
      ctx.quadraticCurveTo(xBase + lean * 0.4, 256, xBase + lean, -10);
      ctx.stroke();

      // Nœuds visibles sur les tiges proches
      if (li > 0) {
        ctx.strokeStyle = li === 2 ? '#1E5128' : '#4C8A40';
        ctx.lineWidth = 2.5;
        for (let t = 0.12; t < 0.95; t += 0.16) {
          const nx = xBase + lean * t;
          const ny = 512 * (1 - t);
          ctx.beginPath();
          ctx.moveTo(nx - w * 0.55, ny);
          ctx.lineTo(nx + w * 0.55, ny);
          ctx.stroke();
        }
      }

      // Touffes de feuilles de bambou lancéolées
      const leafCount = li === 2 ? 18 : 12;
      for (let k = 0; k < leafCount; k++) {
        const t = 0.1 + rand() * 0.85;
        const lx = xBase + lean * t;
        const ly = 512 * (1 - t);
        const side = rand() > 0.5 ? 1 : -1;
        const angle = (rand() * 0.9 - 0.45) + (side > 0 ? 0.55 : Math.PI - 0.55);
        const lLen = (li === 2 ? 55 : 40) + rand() * 40;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(angle - Math.PI / 2);
        ctx.fillStyle = li === 2
          ? (rand() > 0.5 ? '#2B6A32' : '#3F8540')
          : (li === 1 ? '#4E8F40' : '#86B864');
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(lLen * 0.5, -w * 0.45, lLen, 0);
        ctx.quadraticCurveTo(lLen * 0.5, w * 0.5, 0, 0);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  });
  return c;
}

/* ------------------------------------------------------------------ */
/* SOLS : carrelage ardoise sombre (photo 1) et sable (photo 11)       */
/* ------------------------------------------------------------------ */
function drawSlate() {
  const rand = createRandom(606);
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#25292B';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const rowH = 512 / rows;
  const shades = ['#3E4446', '#454B4D', '#363B3D', '#4B5153', '#3A4042'];
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 42;
    for (let col = -1; col < 7; col++) {
      const x = col * 86 + offset + (rand() - 0.5) * 8;
      const w = 84 + (rand() - 0.5) * 10;
      const y = r * rowH;
      ctx.fillStyle = shades[Math.floor(rand() * shades.length)];
      ctx.fillRect(x + 3, y + 3, w - 6, rowH - 6);
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fillRect(x + 3, y + 3, w - 6, 2);
      for (let s = 0; s < 45; s++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(x + 4 + rand() * (w - 8), y + 4 + rand() * (rowH - 8), 1.5 + rand() * 2, 1);
      }
    }
  }
  return c;
}

function drawSand() {
  const rand = createRandom(707);
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#BFA382';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(95,72,46,0.22)' : 'rgba(238,219,188,0.24)';
    ctx.fillRect(x, y, 1 + rand() * 2, 1 + rand() * 2);
  }
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = 'rgba(110,88,64,0.4)';
    ctx.beginPath();
    ctx.ellipse(rand() * 512, rand() * 512, 1.5 + rand() * 2.5, 1.2 + rand() * 1.6, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

/* ------------------------------------------------------------------ */
/* OSIER / ROTIN TRESSÉ (suspensions)                                  */
/* ------------------------------------------------------------------ */
function drawRattan() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4A2E12';
  ctx.fillRect(0, 0, 256, 256);
  const step = 16;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      const odd = ((x + y) / step) % 2 === 0;
      ctx.fillStyle = odd ? '#D49C52' : '#B77E38';
      if (odd) ctx.fillRect(x + 1, y + 3, step - 2, step - 6);
      else ctx.fillRect(x + 3, y + 1, step - 6, step - 2);
      ctx.fillStyle = 'rgba(255,220,150,0.25)';
      if (odd) ctx.fillRect(x + 1, y + 4, step - 2, 2);
      else ctx.fillRect(x + 4, y + 1, 2, step - 2);
    }
  }
  return c;
}

/* ------------------------------------------------------------------ */
/* FÛT PEINT DE TASSES DE CAFÉ (photo 10)                              */
/* ------------------------------------------------------------------ */
function drawCoffeeBarrel() {
  const c = makeCanvas(1024, 512);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 1024, 0);
  g.addColorStop(0, '#1D1E1C');
  g.addColorStop(0.5, '#2B2C29');
  g.addColorStop(1, '#181917');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);

  // Cercles métalliques de renfort
  ctx.fillStyle = '#111210';
  ctx.fillRect(0, 24, 1024, 20);
  ctx.fillRect(0, 468, 1024, 20);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, 27, 1024, 4);
  ctx.fillRect(0, 471, 1024, 4);

  // Motifs blancs peints à la main répétés (2 fois autour du fût)
  for (let k = 0; k < 2; k++) {
    ctx.save();
    ctx.translate(140 + k * 512, 255);
    ctx.strokeStyle = '#F4EFE4';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Grande tasse à café
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-68, -22);
    ctx.lineTo(-58, 48);
    ctx.quadraticCurveTo(0, 66, 58, 48);
    ctx.lineTo(68, -22);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -22, 68, 16, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Anse
    ctx.beginPath();
    ctx.arc(72, 6, 26, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    // Soucoupe
    ctx.beginPath();
    ctx.ellipse(0, 72, 90, 14, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Vapeur artistique
    ctx.lineWidth = 5;
    for (const sx of [-26, 2, 30]) {
      ctx.beginPath();
      ctx.moveTo(sx, -52);
      ctx.bezierCurveTo(sx - 20, -80, sx + 20, -98, sx - 4, -132);
      ctx.stroke();
    }

    // Petite tasse secondaire à côté
    ctx.save();
    ctx.translate(170, 42);
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(-32, -10);
    ctx.lineTo(-26, 30);
    ctx.quadraticCurveTo(0, 40, 26, 30);
    ctx.lineTo(32, -10);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -10, 32, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(34, 8, 13, -1.2, 1.2);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }
  return c;
}

/* ------------------------------------------------------------------ */
/* TABLEAU MENU ARDOISE                                               */
/* ------------------------------------------------------------------ */
function drawMenuBoard() {
  const c = makeCanvas(512, 768);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#222B2A';
  ctx.fillRect(0, 0, 512, 768);
  ctx.strokeStyle = 'rgba(242,234,212,0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, 468, 724);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#F6C66B';
  ctx.font = 'italic 600 54px Georgia, serif';
  ctx.fillText('Café Delmar', 256, 120);

  ctx.fillStyle = '#F4EFE2';
  ctx.font = '700 25px Arial, sans-serif';
  ctx.fillText('CAFÉ · BAR · GRILLADES', 256, 168);

  ctx.strokeStyle = '#F6C66B';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(100, 196);
  ctx.lineTo(412, 196);
  ctx.stroke();

  ctx.textAlign = 'left';
  const lines = [
    ['Poisson braisé au feu de bois', '#FFFFFF'],
    ['Poulet braisé & aloco', '#FFFFFF'],
    ['Attiéké poisson · Riz sauce', '#FFFFFF'],
    ['Jus naturels maison', '#FFFFFF'],
    ['Cocktails & créations du bar', '#FFFFFF'],
  ];
  ctx.font = '500 26px Georgia, serif';
  lines.forEach(([t, col], i) => {
    ctx.fillStyle = col;
    ctx.fillText('•  ' + t, 56, 268 + i * 70);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#F6C66B';
  ctx.font = 'italic 32px Georgia, serif';
  ctx.fillText('Ouvert · Ferme à 02:00', 256, 652);
  ctx.fillStyle = '#E9F2EA';
  ctx.font = '700 28px Arial, sans-serif';
  ctx.fillText('01 92 59 67 16', 256, 706);
  return c;
}

/* ------------------------------------------------------------------ */
/* ENSEIGNE RONDE DELMAR (logo vectoriel net sur canvas WebGL)          */
/* ------------------------------------------------------------------ */
export function drawDelmarLogoOnCanvas(ctx, size, { withPhone = true } = {}) {
  const s = size / 240;
  ctx.save();
  ctx.clearRect(0, 0, size, size);

  // Fond crème circulaire + liseré bambou
  ctx.beginPath();
  ctx.arc(120 * s, 120 * s, 120 * s, 0, Math.PI * 2);
  ctx.fillStyle = LOGO_COLORS.cream;
  ctx.fill();

  ctx.lineWidth = 7 * s;
  ctx.strokeStyle = '#C8A260';
  ctx.beginPath();
  ctx.arc(120 * s, 120 * s, 117 * s, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.4 * s;
  ctx.strokeStyle = '#B28C4E';
  ctx.beginPath();
  ctx.arc(120 * s, 120 * s, 110.5 * s, 0, Math.PI * 2);
  ctx.stroke();

  if (typeof Path2D !== 'undefined') {
    ctx.save();
    ctx.scale(s, s);
    // Arc de cercle ouvert bleu-vert
    ctx.strokeStyle = LOGO_COLORS.teal;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.stroke(new Path2D(LOGO_PATHS.circleArc));

    // Mot Delmar
    ctx.save();
    ctx.translate(120, 108);
    ctx.rotate((4 * Math.PI) / 180);
    ctx.translate(-120, -108);
    ctx.strokeStyle = LOGO_COLORS.teal;
    ctx.lineWidth = 3.9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const d of LOGO_PATHS.delmar) ctx.stroke(new Path2D(d));
    ctx.restore();

    // Fiorino blanc/crème derrière puis vert
    ctx.fillStyle = LOGO_COLORS.teal;
    ctx.fill(new Path2D(LOGO_PATHS.swash));

    // Café en bordeaux
    ctx.save();
    ctx.translate(182, 62);
    ctx.rotate((11 * Math.PI) / 180);
    ctx.translate(-182, -62);
    ctx.strokeStyle = LOGO_COLORS.burgundy;
    ctx.lineWidth = 3.3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const d of LOGO_PATHS.cafe) ctx.stroke(new Path2D(d));
    ctx.lineWidth = 2.5;
    ctx.stroke(new Path2D(LOGO_PATHS.cafeAccent));
    ctx.restore();
    ctx.restore();
  }

  // Baseline tagline (position exacte de l'enseigne)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = LOGO_COLORS.text;
  ctx.font = `700 ${Math.round(11.5 * s)}px Arial, sans-serif`;
  if (ctx.fillText) {
    ctx.fillText('Café · Bar · Grillades', 120 * s, (withPhone ? 164 : 184) * s);
  }

  if (withPhone) {
    ctx.fillStyle = '#183C42';
    ctx.font = `700 ${Math.round(16.5 * s)}px Arial, sans-serif`;
    if (ctx.fillText) ctx.fillText('+229 0192596716', 120 * s, 196 * s);
  }
  ctx.restore();
}

function drawSignCanvas() {
  const c = makeCanvas(1024, 1024);
  const ctx = c.getContext('2d');
  drawDelmarLogoOnCanvas(ctx, 1024, { withPhone: true });
  return c;
}

/* ------------------------------------------------------------------ */
/* HALOS & BRAISES                                                    */
/* ------------------------------------------------------------------ */
function drawGlow() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.22, 'rgba(255,240,200,0.65)');
  g.addColorStop(0.5, 'rgba(255,200,110,0.22)');
  g.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return c;
}

function drawSmoke() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(240,236,228,0.5)');
  g.addColorStop(0.45, 'rgba(225,218,205,0.24)');
  g.addColorStop(1, 'rgba(210,205,195,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return c;
}

function drawEmbers() {
  const rand = createRandom(808);
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1D130D';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 420; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 8 + rand() * 22;
    ctx.fillStyle = '#261912';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 360; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 3 + rand() * 11;
    ctx.fillStyle = rand() > 0.4 ? '#FF6A1A' : '#FFB438';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

/** Jeu complet de textures procédurales PBR (canvas). */
export function createTextureSet() {
  const thatch = drawThatch();
  const woodSlab = drawWoodSlabTop();

  return {
    thatch: finishTexture(thatch.map, { repeat: [6, 3] }),
    thatchBump: finishTexture(thatch.bump, { repeat: [10, 5], srgb: false }),
    wood: finishTexture(drawWood('#966435', '#613B18', '#C08C50', 11), { repeat: [2, 2] }),
    woodLight: finishTexture(drawWood('#C29359', '#8E6230', '#E0BA80', 19), { repeat: [1, 1] }),
    woodDark: finishTexture(drawWood('#5A3A1E', '#351F0D', '#80552B', 29), { repeat: [2, 2] }),
    woodSlabTop: finishTexture(woodSlab, { repeat: [1, 1] }),
    bark: finishTexture(drawWood('#4E3722', '#2A1B0F', '#6E5135', 33), { repeat: [4, 1] }),
    bambooPole: finishTexture(drawBambooPole('#A89B50', '#C6BA6E', '#726A32', '#E4DA98'), { repeat: [1, 3] }),
    bambooBrown: finishTexture(drawBambooPole('#7C5A30', '#9B7643', '#50381B', '#C4A06A'), { repeat: [1, 3] }),
    bambooSlats: finishTexture(drawBambooSlats(), { repeat: [4, 1] }),
    mural: finishTexture(drawBambooMural(), { repeat: [1, 1] }),
    slate: finishTexture(drawSlate(), { repeat: [9, 16] }),
    sand: finishTexture(drawSand(), { repeat: [28, 32] }),
    rattan: finishTexture(drawRattan(), { repeat: [3, 2] }),
    barrel: finishTexture(drawCoffeeBarrel(), { repeat: [1, 1] }),
    menuBoard: finishTexture(drawMenuBoard(), { repeat: [1, 1] }),
    signFace: finishTexture(drawSignCanvas(), { repeat: [1, 1] }),
    glow: finishTexture(drawGlow(), { repeat: [1, 1] }),
    smoke: finishTexture(drawSmoke(), { repeat: [1, 1] }),
    embers: finishTexture(drawEmbers(), { repeat: [2, 1] }),
  };
}
