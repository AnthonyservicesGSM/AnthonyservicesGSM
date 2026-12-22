import * as THREE from '../vendor/three.module.min.js';
import { SIGN_LOGO } from './logoPaths.js';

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
  // Contexte 2D conservé en mémoire CPU (évite les synchronisations GPU lentes lors des normal maps)
  c.getContext('2d', { willReadFrequently: true });
  return c;
}

function finishTexture(canvas, { repeat = [1, 1], srgb = true, wrap = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = 8;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Convertit la luminance d'un canvas couleur en normal map tangent-space (Sobel). */
function makeNormalFromCanvas(source, strength = 2.5, tile = true) {
  const sw = source.width, sh = source.height;
  const w = Math.max(1, Math.min(256, sw));
  const h = Math.max(1, Math.round(sh * (w / sw)));
  const work = makeCanvas(w, h);
  const wctx = work.getContext('2d');
  wctx.drawImage(source, 0, 0, w, h);
  const src = wctx.getImageData(0, 0, w, h).data;

  const lum = new Float32Array(w * h);
  for (let i = 0, n = w * h; i < n; i++) {
    const j = i * 4;
    lum[i] = (src[j] * 0.299 + src[j + 1] * 0.587 + src[j + 2] * 0.114) * (1 / 255);
  }

  const outC = makeCanvas(w, h);
  const octx = outC.getContext('2d');
  const img = octx.createImageData(w, h);
  const out = img.data;
  const colMap = new Int32Array(w);
  for (let x = 0; x < w; x++) colMap[x] = tile ? ((x % w) + w) % w : Math.max(0, Math.min(w - 1, x));

  for (let y = 0; y < h; y++) {
    let ym = y - 1, yp = y + 1;
    if (tile) {
      ym = ((ym % h) + h) % h;
      yp = ((yp % h) + h) % h;
    } else {
      ym = Math.max(0, ym);
      yp = Math.min(h - 1, yp);
    }
    const rM = ym * w, r0 = y * w, rP = yp * w;
    const rowBase = r0 * 4;
    for (let x = 0; x < w; x++) {
      const xm = colMap[(x - 1 + w) % w], xp = colMap[(x + 1) % w], xc = colMap[x];
      const tl = lum[rM + xm], t = lum[rM + xc], tr = lum[rM + xp];
      const l = lum[r0 + xm], r = lum[r0 + xp];
      const bl = lum[rP + xm], b = lum[rP + xc], br = lum[rP + xp];
      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny = dy * strength;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      nx *= invLen; ny *= invLen;
      const i = rowBase + x * 4;
      out[i] = (nx * 0.5 + 0.5) * 255;
      out[i + 1] = (ny * 0.5 + 0.5) * 255;
      out[i + 2] = (invLen * 0.5 + 0.5) * 255;
      out[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return outC;
}

/* ------------------------------------------------------------------ */
/* CHAUME (v = sens faîtage -> égout : canvas y grand = bas de versant) */
/* Tiges dessinées verticalement, couches horizontales superposées.      */
/* ------------------------------------------------------------------ */
function drawThatch() {
  const rand = createRandom(101);
  const W = 512, H = 512;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#6F5634';
  ctx.fillRect(0, 0, W, H);

  const courses = 8;
  const ch = H / courses; // 64 px par couche -> périodique en Y !
  const palette = ['#B9975B', '#CCA96E', '#A2834C', '#D8B982', '#8F713F', '#BE9C61', '#846838', '#C4A66D'];

  for (let row = 0; row < courses; row++) {
    const y0 = row * ch;
    // Chaume chaud doré-brun en haut de couche, brun chaud au pied de couche (pas de gris blanchâtre)
    const g = ctx.createLinearGradient(0, y0, 0, y0 + ch);
    g.addColorStop(0, '#86693E');
    g.addColorStop(0.45, '#9A7C4C');
    g.addColorStop(0.88, '#B8945B');
    g.addColorStop(1, '#6B5230');
    ctx.fillStyle = g;
    ctx.fillRect(0, y0, W, ch);

    // Tiges de paille dessinées à cheval pour assurer la répétition sans couture (brins verticaux en y)
    for (let i = 0; i < 720; i++) {
      const x = rand() * W;
      const sy = y0 + rand() * ch * 0.55 - 6;
      const len = 26 + rand() * 56;
      const dx = (rand() - 0.5) * 10;
      const col = palette[Math.floor(rand() * palette.length)];
      const lw = 1.3 + rand() * 2.0;
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.globalAlpha = 0.65 + rand() * 0.35;
      for (const ox of [-W, 0, W]) {
        ctx.beginPath();
        ctx.moveTo(x + ox, sy);
        ctx.quadraticCurveTo(x + dx * 0.5 + ox, sy + len * 0.5, x + dx + ox, sy + len);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // Ombre portée franche sous le bord de la couche (relief des couches de chaume)
    ctx.fillStyle = 'rgba(52,36,18,0.34)';
    ctx.fillRect(0, y0 + ch - 5, W, 5);
    ctx.fillStyle = 'rgba(255,238,196,0.28)';
    ctx.fillRect(0, y0 + 2, W, 2.5);
  }
  return c;
}

/** Intrados du toit : nattes de paille et rameaux tressés (ton chaud naturel). */
function drawThatchUnder() {
  const rand = createRandom(112);
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8C7150';
  ctx.fillRect(0, 0, 512, 512);
  // Sous-face de chaume et lattes de bambou chauds (tons miel naturels de la véranda réelle)
  const pal = ['#C9AF84', '#D8C096', '#BEA375', '#E2CCA4', '#B29668', '#D1B78B'];
  for (let y = 0; y < 512; y += 4) {
    for (let k = 0; k < 8; k++) {
      const x = (k * 67 + (y % 13) * 7) % 512;
      ctx.strokeStyle = pal[Math.floor(rand() * pal.length)];
      ctx.lineWidth = 2.5 + rand() * 1.6;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 56 + rand() * 30, y + (rand() - 0.5) * 2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  // Lattes de bambou clair tressées en sous-toiture (berceaux horizontaux chauds)
  for (let y = 24; y < 512; y += 64) {
    ctx.fillStyle = '#8A6B44';
    ctx.fillRect(0, y, 512, 5);
    ctx.fillStyle = 'rgba(250,228,188,0.42)';
    ctx.fillRect(0, y + 1, 512, 2);
  }
  return c;
}

/** Bande de franges de paille en fin d'épout (RGBA alphaTest) : chute irrégulière de tiges. */
function drawThatchFringe() {
  const rand = createRandom(143);
  const W = 512, H = 256;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  // Partie haute compacte (contre la toiture) puis mèches qui s'éfilent vers le bas
  const pal = ['#B6955C', '#C8A76E', '#9B7B47', '#D5B780', '#876A3C', '#C09E63', '#A88752'];
  for (let i = 0; i < 1900; i++) {
    const x = rand() * W;
    const top = -6 + rand() * 24;
    const len = 110 + rand() * 125;
    const bottom = Math.min(H + 10, top + len + Math.pow(rand(), 1.4) * 40);
    const dx = (rand() - 0.5) * 14;
    ctx.strokeStyle = pal[Math.floor(rand() * pal.length)];
    ctx.lineWidth = 1.6 + rand() * 2.6;
    ctx.lineCap = 'butt';
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + dx * 0.3, (top + bottom) * 0.5);
    ctx.lineTo(x + dx, bottom);
    ctx.stroke();
    // Copie décalée pour tuilage horizontal parfait
    if (x < 20) {
      ctx.beginPath(); ctx.moveTo(x + W, top); ctx.lineTo(x + W + dx, bottom); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  return c;
}

/* ------------------------------------------------------------------ */
/* BOIS & ÉCORCE                                                      */
/* ------------------------------------------------------------------ */
function drawWood(base = '#9E6D3C', dark = '#6B4420', light = '#C4925A', seed = 202) {
  const rand = createRandom(seed);
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);

  // Longues fibres qui s'enroulent doucement autour des nœuds
  for (let i = 0; i < 520; i++) {
    const y = rand() * 512;
    ctx.strokeStyle = rand() > 0.42 ? dark : light;
    ctx.globalAlpha = 0.10 + rand() * 0.26;
    ctx.lineWidth = 0.6 + rand() * 2.4;
    const freq = 0.012 + rand() * 0.012;
    const ph = rand() * 6.28;
    ctx.beginPath();
    for (let x = -8; x <= 520; x += 16) {
      const yy = y + Math.sin(x * freq + ph) * 5 + Math.sin(x * 0.05 + i) * 1.2;
      if (x === -8) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // Nœuds ovales naturels
  for (let k = 0; k < 7; k++) {
    const x = rand() * 512;
    const y = rand() * 512;
    for (let r = 18; r > 2; r -= 2) {
      ctx.strokeStyle = dark;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 2.5, r * 0.55, (rand() - 0.5) * 0.1, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  return c;
}

function drawWoodSlabTop() {
  const rand = createRandom(77);
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(240, 250, 10, 256, 256, 270);
  g.addColorStop(0, '#DAB47C');
  g.addColorStop(0.55, '#C89B62');
  g.addColorStop(0.85, '#B4864C');
  g.addColorStop(1, '#946838');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Cernes organiques serrés
  for (let i = 1; i <= 62; i++) {
    const r = i * 4.1;
    ctx.strokeStyle = i % 4 === 0 ? '#8B5C2B' : '#AE8048';
    ctx.globalAlpha = 0.22 + rand() * 0.22;
    ctx.lineWidth = 0.9 + rand() * 1.3;
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.07) {
      const wob = Math.sin(a * 3 + i * 0.3) * 2.8 + Math.cos(a * 7) * 1.5;
      const x = 256 + Math.cos(a) * (r + wob);
      const y = 256 + Math.sin(a) * (r + wob) * 0.94;
      if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Rayons médullaires fins
  for (let k = 0; k < 90; k++) {
    const a = rand() * Math.PI * 2;
    ctx.strokeStyle = '#9C6E38';
    ctx.globalAlpha = 0.12;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(a) * 20, 256 + Math.sin(a) * 20);
    ctx.lineTo(256 + Math.cos(a) * 250, 256 + Math.sin(a) * 250);
    ctx.stroke();
  }
  // Fente naturelle de séchage
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = '#5E3D1B';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(256, 256);
  ctx.lineTo(390, 130);
  ctx.lineTo(470, 80);
  ctx.stroke();
  ctx.globalAlpha = 1;
  return c;
}

/* ------------------------------------------------------------------ */
/* BAMBOU : tiges miel naturel (pas jaune plastique) & demi-cannes      */
/* ------------------------------------------------------------------ */
function drawBambooPole(baseA, baseB, nodeCol, hiCol, seed = 303) {
  const rand = createRandom(seed);
  const c = makeCanvas(256, 512);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, baseA);
  g.addColorStop(0.32, baseB);
  g.addColorStop(0.55, baseB);
  g.addColorStop(1, baseA);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 512);

  // Fibres verticales & petites taches de patine
  for (let i = 0; i < 340; i++) {
    const x = rand() * 256;
    ctx.strokeStyle = rand() > 0.5 ? baseA : baseB;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 0.7 + rand() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (rand() - 0.5) * 2, 512);
    ctx.stroke();
  }
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = 'rgba(70,52,25,0.12)';
    ctx.beginPath();
    ctx.ellipse(rand() * 256, rand() * 512, 1 + rand() * 3, 2 + rand() * 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Nœuds périodiques tous les 128 px (v=1 en haut ; peu importe la phase avec CylinderGeometry)
  for (const y of [64, 192, 320, 448]) {
    ctx.fillStyle = 'rgba(40,28,12,0.45)';
    ctx.fillRect(0, y - 7, 256, 14);
    ctx.fillStyle = nodeCol;
    ctx.fillRect(0, y - 3.5, 256, 7);
    ctx.fillStyle = hiCol;
    ctx.fillRect(0, y + 3.5, 256, 3.5);
  }
  return c;
}

/** Clair-voie de demi-cannes de bambou (demi-cylindres ombrés par culm + ligatures). */
function drawBambooSlats() {
  const rand = createRandom(404);
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7C5E38';
  ctx.fillRect(0, 0, 512, 512);
  const n = 16;
  const cw = 512 / n; // 32 px par canne -> 16 cannes exactes sur 512 px
  for (let i = 0; i < n; i++) {
    const x0 = i * cw;
    const tone = 0.86 + rand() * 0.26;
    const baseR = 188 * tone, baseG = 150 * tone, baseB = 90 * tone;
    const grad = ctx.createLinearGradient(x0, 0, x0 + cw, 0);
    grad.addColorStop(0, `rgb(${Math.round(baseR * 0.7)},${Math.round(baseG * 0.7)},${Math.round(baseB * 0.7)})`);
    grad.addColorStop(0.35, `rgb(${Math.round(Math.min(255, baseR * 1.14))},${Math.round(Math.min(255, baseG * 1.12))},${Math.round(baseB * 1.1)})`);
    grad.addColorStop(0.6, `rgb(${Math.round(baseR)},${Math.round(baseG)},${Math.round(baseB)})`);
    grad.addColorStop(1, `rgb(${Math.round(baseR * 0.66)},${Math.round(baseG * 0.66)},${Math.round(baseB * 0.66)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(x0 + 1, 0, cw - 2, 512);

    // Fibres verticales fines sur chaque demi-canne
    for (let f = 0; f < 10; f++) {
      ctx.strokeStyle = f % 2 === 0 ? 'rgba(255,236,190,0.10)' : 'rgba(60,36,12,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const fx = x0 + 3 + rand() * (cw - 6);
      ctx.moveTo(fx, 0);
      ctx.lineTo(fx, 512);
      ctx.stroke();
    }
    // Nœuds alignés approximativement (léger décalage naturel de quelques px)
    for (const ny of [96, 320]) {
      const yy = ny + ((i % 3) - 1) * 6;
      ctx.fillStyle = 'rgba(58,38,16,0.65)';
      ctx.fillRect(x0 + 1.5, yy, cw - 3, 4);
      ctx.fillStyle = 'rgba(235,205,145,0.35)';
      ctx.fillRect(x0 + 1.5, yy + 4, cw - 3, 2);
    }
  }
  // Deux liens tressés sombres (cordage autour des baguettes)
  for (const ry of [52, 472]) {
    ctx.fillStyle = 'rgba(44,28,12,0.88)';
    ctx.fillRect(0, ry - 4, 512, 8);
    for (let x = 0; x < 512; x += 6) {
      ctx.strokeStyle = '#7D5B34';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(x, ry - 4); ctx.lineTo(x + 4, ry + 4); ctx.stroke();
    }
  }
  return c;
}

/** Fresque bambous verts (photo salon aux banquettes rouges) — fond vert tendre lumineux. */
function drawBambooMural() {
  // Tuile 1024x512 mappée sur 5,0 m x 2,5 m de mur (pixels carrés, cannes non étirées).
  // Réf. salon-banquettes-rouges.jpg : plâtre jaune-lime chaud visible entre des tiges olive peintes & feuilles douces.
  const rand = createRandom(505);
  const W = 1024, H = 512;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#DAE69A');
  bg.addColorStop(0.5, '#CEE088');
  bg.addColorStop(1, '#BDD372');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 22; i++) {
    const gx = rand() * W, gy = rand() * H, gr = 100 + rand() * 130;
    const rg = ctx.createRadialGradient(gx, gy, 6, gx, gy, gr);
    rg.addColorStop(0, i % 2 === 0 ? 'rgba(250,252,205,0.13)' : 'rgba(150,185,90,0.10)');
    rg.addColorStop(1, 'rgba(206,224,135,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
  }
  for (let i = 0; i < 2200; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,225,0.05)' : 'rgba(100,130,50,0.035)';
    ctx.fillRect(rand() * W, rand() * H, 2, 2);
  }

  const drawWrapped = (fn, xRef, margin) => {
    for (const ox of [-W, 0, W]) {
      if (xRef + ox < -margin || xRef + ox > W + margin) continue;
      ctx.save(); ctx.translate(ox, 0); fn(); ctx.restore();
    }
  };

  // Touffe de feuilles de bambou peintes (style aquarelle/huile souple, lancéolées)
  const drawLeafSpray = (lx, ly, dirAngle, scale, colA, colB) => {
    for (let k = 0; k < 6; k++) {
      const a = dirAngle + (k - 2.5) * 0.36 + (rand() - 0.5) * 0.2;
      const lLen = (26 + rand() * 22) * scale;
      const wid = (4.5 + rand() * 3.5) * scale;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(a);
      ctx.globalAlpha *= 0.82;
      ctx.fillStyle = k % 2 === 0 ? colA : colB;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(lLen * 0.42, -wid, lLen, lLen * 0.12);
      ctx.quadraticCurveTo(lLen * 0.45, wid * 0.9, 0, 0);
      ctx.fill();
      ctx.restore();
    }
  };

  const layers = [
    { xs: [0.04, 0.16, 0.28, 0.4, 0.53, 0.65, 0.77, 0.89], wMin: 9, wMax: 14, alpha: 0.5, cA: '#ADC47E', cB: '#98B56A', node: 'rgba(92,124,58,0.3)', step: 88, leafA: '#86AA59', leafB: '#9DBE6C', prob: 0.3, leafScale: 0.85 },
    { xs: [0.1, 0.235, 0.36, 0.5, 0.64, 0.79, 0.925], wMin: 17, wMax: 25, alpha: 0.8, cA: '#8FB263', cB: '#739849', node: 'rgba(62,94,36,0.48)', step: 98, leafA: '#6D9743', leafB: '#88AB58', prob: 0.4, leafScale: 1.0 },
    { xs: [0.2, 0.58, 0.86], wMin: 30, wMax: 40, alpha: 0.88, cA: '#7EA151', cB: '#5D8537', node: 'rgba(54,82,28,0.6)', step: 110, leafA: '#5D8B37', leafB: '#7AA14C', prob: 0.5, leafScale: 1.15 },
  ];

  layers.forEach((layer) => {
    ctx.save();
    ctx.globalAlpha = layer.alpha;
    layer.xs.forEach((frac, ii) => {
      const xBase = frac * W + ((ii * 23) % 25) - 12;
      const w = layer.wMin + rand() * (layer.wMax - layer.wMin);
      const lean = (rand() - 0.5) * 30;
      const phase = 20 + ((ii * 37) % layer.step);
      drawWrapped(() => {
        const gC = ctx.createLinearGradient(xBase - w * 0.5, 0, xBase + w * 0.5, 0);
        gC.addColorStop(0, layer.cA);
        gC.addColorStop(0.45, layer.cB);
        gC.addColorStop(1, layer.cB);
        ctx.strokeStyle = gC;
        ctx.lineWidth = w;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(xBase, H + 12);
        ctx.quadraticCurveTo(xBase + lean * 0.3, H * 0.5, xBase + lean, -12);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(56,86,30,0.22)';
        ctx.lineWidth = Math.max(2, w * 0.24);
        ctx.beginPath();
        ctx.moveTo(xBase + w * 0.28, H + 12);
        ctx.quadraticCurveTo(xBase + w * 0.28 + lean * 0.3, H * 0.5, xBase + w * 0.28 + lean, -12);
        ctx.stroke();

        for (let ny = phase; ny < H; ny += layer.step) {
          const nx = xBase + lean * (1 - ny / H);
          ctx.strokeStyle = layer.node;
          ctx.lineWidth = w > 28 ? 3.6 : 2.6;
          ctx.beginPath();
          ctx.moveTo(nx - w * 0.52, ny);
          ctx.lineTo(nx + w * 0.52, ny);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(244,250,200,0.34)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(nx - w * 0.46, ny - 3);
          ctx.lineTo(nx + w * 0.46, ny - 3);
          ctx.stroke();

          if (rand() < layer.prob && ny > 45 && ny < H - 30) {
            const side = rand() > 0.5 ? 1 : -1;
            drawLeafSpray(nx + side * w * 0.45, ny, side > 0 ? 0.25 : Math.PI - 0.25, layer.leafScale, layer.leafA, layer.leafB);
          }
        }
      }, xBase, 140);
    });
    ctx.restore();
  });

  const footG = ctx.createLinearGradient(0, H - 48, 0, H);
  footG.addColorStop(0, 'rgba(100,130,46,0)');
  footG.addColorStop(1, 'rgba(90,120,40,0.16)');
  ctx.fillStyle = footG;
  ctx.fillRect(0, H - 48, W, 48);
  return c;
}

/** Peau de poisson braisé : dorure caramel dorée croustillante avec traces de grill et mélanine (photos 1 & 6). */
function drawFishSkinGrill() {
  const rand = createRandom(818);
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, '#7E471E');
  g.addColorStop(0.5, '#693917');
  g.addColorStop(1, '#4A260E');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  // Plages caramélisées dorées-bronze et taches noircies de braise
  for (let i = 0; i < 260; i++) {
    const x = rand() * 256, y = rand() * 256;
    ctx.fillStyle = rand() > 0.42 ? `rgba(52,24,9,${0.14 + rand() * 0.3})` : `rgba(196,124,52,${0.14 + rand() * 0.24})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 5 + rand() * 20, 4 + rand() * 12, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Texture peau rôtie
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(235,174,96,0.11)' : 'rgba(38,17,6,0.2)';
    ctx.fillRect(rand() * 256, rand() * 256, 2, 3 + rand() * 4);
  }
  // Marques de grill franches (lignes brun-charbon irrégulières)
  ctx.strokeStyle = 'rgba(28,14,6,0.76)';
  ctx.lineCap = 'round';
  for (let x = -20; x < 290; x += 32) {
    ctx.lineWidth = 7 + rand() * 4;
    ctx.beginPath();
    ctx.moveTo(x, -8);
    ctx.quadraticCurveTo(x + 22, 128, x + 48, 264);
    ctx.stroke();
  }
  return c;
}

/** Fond de niche du bar rétroéclairé : bois ocre chaud baigné de nappes de lumière ambrée (bar-bambou-bouteilles.jpg). */
function drawBarNicheBack() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8A592B';
  ctx.fillRect(0, 0, 512, 512);
  // Planches verticales teintées chêne miel
  for (let x = 0; x < 512; x += 64) {
    ctx.fillStyle = (x / 64) % 2 === 0 ? 'rgba(150,98,48,0.45)' : 'rgba(120,76,36,0.32)';
    ctx.fillRect(x, 0, 62, 512);
    ctx.fillStyle = 'rgba(45,24,8,0.35)';
    ctx.fillRect(x + 62, 0, 2, 512);
  }
  // 4 grands halos lumineux ambrés doux répartis en largeur (lumière chaude sur fond de niche)
  for (const cx of [64, 192, 320, 448]) {
    const rg = ctx.createRadialGradient(cx, 230, 12, cx, 250, 165);
    rg.addColorStop(0, 'rgba(255,214,112,0.95)');
    rg.addColorStop(0.38, 'rgba(244,164,52,0.68)');
    rg.addColorStop(0.72, 'rgba(232,146,56,0.22)');
    rg.addColorStop(1, 'rgba(140,85,30,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(cx - 170, 40, 340, 430);
  }
  // Voile sombre discret en pied (ombre sous les étagères)
  const vg = ctx.createLinearGradient(0, 340, 0, 512);
  vg.addColorStop(0, 'rgba(45,24,8,0)');
  vg.addColorStop(1, 'rgba(45,24,8,0.28)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 340, 512, 172);
  return c;
}

/** Façades de bâtiments urbains de Cotonou vus au loin au-dessus des paillotes (béton clair + rangées de fenêtres). */
function drawCityBlock() {
  const rand = createRandom(1414);
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#C9C7C0';
  ctx.fillRect(0, 0, 256, 256);
  for (let f = 0; f < 4; f++) {
    const y = 12 + f * 62;
    ctx.fillStyle = '#B5B2AA';
    ctx.fillRect(0, y + 42, 256, 4);
    for (let w = 0; w < 5; w++) {
      const x = 14 + w * 48;
      ctx.fillStyle = rand() > 0.35 ? '#6C7B83' : '#83929A';
      ctx.fillRect(x, y, 28, 34);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(x, y, 28, 3);
    }
  }
  return c;
}

/* ------------------------------------------------------------------ */
/* SOLS : ardoise satinée (photo 4) et sable chaud                     */
/* ------------------------------------------------------------------ */
function drawSlate() {
  const rand = createRandom(606);
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3E3B38'; // joints gris chaud neutre

  ctx.fillRect(0, 0, 512, 512);
  const rows = 4;
  const cols = 4;
  const rowH = 512 / rows;
  const colW = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + offset;
      const y = r * rowH;
      const v = 56 + rand() * 20;
      const tintR = v + 2;
      const tintG = v + 2;
      const tintB = v + 1;
      const gx = x + 2.5, gy = y + 2.5, gw = colW - 5, gh = rowH - 5;
      const grad = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
      grad.addColorStop(0, `rgb(${Math.round(tintR + 10)},${Math.round(tintG + 10)},${Math.round(tintB + 11)})`);
      grad.addColorStop(1, `rgb(${Math.round(tintR - 5)},${Math.round(tintG - 4)},${Math.round(tintB - 3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(gx, gy, gw, gh);
      // Texture minérale schisteuse striée (ardoise satinée)
      for (let s = 0; s < 170; s++) {
        const sx = gx + rand() * gw;
        const sy = gy + rand() * gh;
        ctx.fillStyle = rand() > 0.48 ? 'rgba(225,232,238,0.06)' : 'rgba(0,0,0,0.09)';
        ctx.fillRect(sx, sy, 2 + rand() * 7, 1);
      }
      // Biseau lumineux discret en haut/gauche
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fillRect(gx, gy, gw, 2);
      ctx.fillRect(gx, gy, 2, gh);
    }
  }
  return c;
}

function drawSand() {
  const rand = createRandom(707);
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#B99C76';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 17000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(92,68,40,0.22)' : 'rgba(236,212,172,0.24)';
    ctx.fillRect(x, y, 1 + rand() * 2, 1 + rand() * 2);
  }
  // Petites ondulations de balayage / pas discrets
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(110,86,56,0.22)' : 'rgba(232,206,165,0.2)';
    ctx.beginPath();
    ctx.ellipse(rand() * 512, rand() * 512, 8 + rand() * 18, 2 + rand() * 4, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

function drawStone() {
  const rand = createRandom(733);
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7D766B';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,246,230,0.10)' : 'rgba(30,25,18,0.12)';
    ctx.beginPath();
    ctx.arc(rand() * 256, rand() * 256, 0.8 + rand() * 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let k = 0; k < 12; k++) {
    ctx.strokeStyle = 'rgba(50,44,35,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rand() * 256, rand() * 256);
    ctx.lineTo(rand() * 256, rand() * 256);
    ctx.stroke();
  }
  return c;
}

function drawBrickClay() {
  const rand = createRandom(819);
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#A95232';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1600; i++) {
    const x = rand() * 128, y = rand() * 128;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,190,130,0.12)' : 'rgba(70,24,10,0.15)';
    ctx.fillRect(x, y, 1 + rand() * 2.5, 1 + rand() * 1.8);
  }
  return c;
}

/* ------------------------------------------------------------------ */
/* TISSUS, ROTIN, LANTERNES                                           */
/* ------------------------------------------------------------------ */
function drawRedFabric() {
  const rand = createRandom(611);
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#C9202B';
  ctx.fillRect(0, 0, 256, 256);
  // Tissage fin (trame + chaîne)
  for (let i = 0; i < 256; i += 4) {
    ctx.fillStyle = 'rgba(255,145,140,0.11)';
    ctx.fillRect(i, 0, 2, 256);
    ctx.fillRect(0, i, 256, 2);
    ctx.fillStyle = 'rgba(50,4,10,0.14)';
    ctx.fillRect(i + 2, 0, 2, 256);
  }
  // Patine velours douce
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,120,115,0.05)' : 'rgba(40,0,8,0.08)';
    ctx.beginPath();
    ctx.arc(rand() * 256, rand() * 256, 1 + rand() * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

function drawRattan() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3B2410';
  ctx.fillRect(0, 0, 256, 256);
  const step = 16;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      const odd = ((x + y) / step) % 2 === 0;
      ctx.fillStyle = odd ? '#C99650' : '#AE7B38';
      if (odd) {
        ctx.fillRect(x + 0.5, y + 2, step - 1, step - 4);
        ctx.fillStyle = 'rgba(255,228,170,0.32)';
        ctx.fillRect(x + 1, y + 3, step - 2, 3);
        ctx.fillStyle = 'rgba(50,25,5,0.35)';
        ctx.fillRect(x + 1, y + step - 5, step - 2, 3);
      } else {
        ctx.fillRect(x + 2, y + 0.5, step - 4, step - 1);
        ctx.fillStyle = 'rgba(255,228,170,0.28)';
        ctx.fillRect(x + 3, y + 1, 3, step - 2);
        ctx.fillStyle = 'rgba(50,25,5,0.35)';
        ctx.fillRect(x + step - 6, y + 1, 3, step - 2);
      }
    }
  }
  return c;
}

/** Lanterne rouge plissée : anneaux horizontaux (y canvas = v le long du profil Lathe). */
function drawLantern() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#D42C1E';
  ctx.fillRect(0, 0, 512, 512);

  // Plis verticaux du papier/soie (légère modulation autour de u)
  for (let x = 0; x < 512; x += 16) {
    const g = ctx.createLinearGradient(x, 0, x + 16, 0);
    g.addColorStop(0, 'rgba(90,5,5,0.18)');
    g.addColorStop(0.5, 'rgba(255,120,80,0.14)');
    g.addColorStop(1, 'rgba(90,5,5,0.18)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 16, 512);
  }
  // Baleines horizontales fines (coques de bambou sous le papier rouge)
  for (let y = 48; y < 480; y += 30) {
    ctx.fillStyle = 'rgba(88,10,8,0.42)';
    ctx.fillRect(0, y, 512, 3.5);
    ctx.fillStyle = 'rgba(255,140,95,0.28)';
    ctx.fillRect(0, y + 3.5, 512, 2.5);
  }
  // Bandeaux brocart dorés sombres en haut et en bas du globe (proche des collerettes)
  for (const gy of [12, 478]) {
    ctx.fillStyle = '#7A1612';
    ctx.fillRect(0, gy - 10, 512, 20);
    ctx.fillStyle = '#D9A24B';
    ctx.fillRect(0, gy - 7, 512, 2.5);
    ctx.fillRect(0, gy + 4.5, 512, 2.5);
    ctx.fillStyle = '#E8BE68';
    for (let x = 0; x < 512; x += 16) ctx.fillRect(x, gy - 1.5, 8, 3);
  }
  return c;
}

function drawCoffeeBarrel() {
  const c = makeCanvas(1024, 512);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 1024, 0);
  g.addColorStop(0, '#1D1E1C');
  g.addColorStop(0.5, '#2B2C29');
  g.addColorStop(1, '#181917');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);

  ctx.fillStyle = '#111210';
  ctx.fillRect(0, 24, 1024, 20);
  ctx.fillRect(0, 468, 1024, 20);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, 27, 1024, 4);
  ctx.fillRect(0, 471, 1024, 4);

  for (let k = 0; k < 2; k++) {
    ctx.save();
    ctx.translate(140 + k * 512, 255);
    ctx.strokeStyle = '#F4EFE4';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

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
    ctx.beginPath();
    ctx.arc(72, 6, 26, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 72, 90, 14, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 5;
    for (const sx of [-26, 2, 30]) {
      ctx.beginPath();
      ctx.moveTo(sx, -52);
      ctx.bezierCurveTo(sx - 20, -80, sx + 20, -98, sx - 4, -132);
      ctx.stroke();
    }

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

  ctx.fillStyle = '#F4EFE2';
  ctx.font = '600 30px Georgia, serif';
  const lines = ['Poisson braisé', 'Capitaine braisé', 'Poulet braisé', 'Attiéké au poisson', 'Aloco', 'Jus naturels frais'];
  lines.forEach((t, i) => ctx.fillText(t, 256, 270 + i * 62));

  ctx.fillStyle = '#F6C66B';
  ctx.font = 'italic 600 28px Georgia, serif';
  ctx.fillText('Sur demande et au feu de bois', 256, 672);
  return c;
}

/* ------------------------------------------------------------------ */
/* ENSEIGNE RONDE 3D : plaque émaillée bleutée officielle (photos 3 & 2) */
/* ------------------------------------------------------------------ */
function drawSignCanvas() {
  const size = 1024;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.save();
  ctx.scale(size / 1024, size / 1024);

  // Disque émaillé bleu glacier très pâle (photo officielle enseigne-delmar-logo.jpg)
  const bg = ctx.createRadialGradient(455, 385, 45, 512, 512, 516);
  bg.addColorStop(0, '#EAF8FD');
  bg.addColorStop(0.62, '#DCF2FC');
  bg.addColorStop(1, '#BCE3F4');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.arc(512, 512, 512, 0, Math.PI * 2); ctx.fill();

  // Léger reflet métallique d'émail
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.arc(512, 512, 496, Math.PI * 1.05, Math.PI * 1.6); ctx.stroke();
  ctx.strokeStyle = 'rgba(55,110,135,0.14)';
  ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(512, 512, 498, -0.2, Math.PI * 0.62); ctx.stroke();

  // Arcs fins du cercle bleu-vert (haut et bas, partiellement recouverts par Delmar au centre)
  const R = SIGN_LOGO.ring;
  ctx.strokeStyle = '#1B6270';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.ellipse(R.cx, R.cy, R.rx, R.ry, 0, (R.topStartDeg * Math.PI) / 180, (R.topEndDeg * Math.PI) / 180, false);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(R.cx, R.cy, R.rx, R.ry, 0, (R.botStartDeg * Math.PI) / 180, (R.botEndDeg * Math.PI) / 180, true);
  ctx.stroke();

  // « Delmar » script bleu-vert pétrole (D à boucle ouverte et jambage clair -> jamais Oelmar !)
  ctx.strokeStyle = SIGN_LOGO.delmarTeal;
  ctx.lineWidth = SIGN_LOGO.dLineWidth;
  ctx.stroke(new Path2D(SIGN_LOGO.dPath));
  ctx.lineWidth = SIGN_LOGO.elmarLineWidth;
  for (const d of SIGN_LOGO.elmar) ctx.stroke(new Path2D(d));
  ctx.lineWidth = 13;
  ctx.stroke(new Path2D(SIGN_LOGO.dFlourish));

  // « Café » bordeaux-framboise en script au-dessus à droite
  ctx.strokeStyle = SIGN_LOGO.cafeBurgundy;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = SIGN_LOGO.cafeLineWidth;
  for (const d of SIGN_LOGO.cafe) ctx.stroke(new Path2D(d));
  ctx.lineWidth = 10.5;
  ctx.stroke(new Path2D(SIGN_LOGO.cafeFBar));
  ctx.lineWidth = 12;
  ctx.stroke(new Path2D(SIGN_LOGO.cafeAccent));

  // Mentions officielles
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(505, 600);
  ctx.rotate(0.03);
  ctx.fillStyle = '#175866';
  ctx.font = '700 43px "DejaVu Sans", Arial, sans-serif';
  ctx.fillText('Café · Bar · Grillades', 0, 0, 545);
  ctx.restore();

  ctx.save();
  ctx.translate(498, 852);
  ctx.rotate(0.025);
  ctx.fillStyle = '#134D5B';
  ctx.font = '700 72px "DejaVu Sans", Arial, sans-serif';
  ctx.fillText('+229 0192596716', 0, 0, 690);
  ctx.restore();

  ctx.restore();
  return c;
}

/* ------------------------------------------------------------------ */
/* FEUILLAGES PROCÉDURAUX (RGBA avec alpha pour alphaTest -> vrais     */
/* feuilles découpées, ombres filtrées au sol, PAS de boules vertes !)  */
/* ------------------------------------------------------------------ */

/** Fronde de cocotier : base en BAS du canvas (v=0 à l'attache), pointe en HAUT du canvas (v=1). */
function drawPalmFrondTexture() {
  const rand = createRandom(901);
  const W = 512, H = 1024;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const py = (t) => (H - 16) - t * (H - 30);
  const spineX = (t) => W * 0.5 + Math.sin(t * Math.PI * 1.4) * 8;

  // Nervure centrale (rachis) partant du bas vers le sommet
  ctx.lineCap = 'round';
  for (let s = 0; s < 28; s++) {
    const t0 = s / 28, t1 = (s + 1) / 28;
    ctx.strokeStyle = t0 < 0.25 ? '#687233' : '#859744';
    ctx.lineWidth = 11 * (1 - t0 * 0.82);
    ctx.beginPath();
    ctx.moveTo(spineX(t0), py(t0));
    ctx.lineTo(spineX(t1), py(t1));
    ctx.stroke();
  }

  const pairs = 64;
  for (let i = 1; i <= pairs; i++) {
    const t = i / (pairs + 1);
    const baseY = py(t);
    const baseX = spineX(t);
    // Profil : courtes à la base, longues au milieu, fines en pointe
    const prof = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.82)), 0.85);
    const lenBase = 28 + prof * 215;

    for (const side of [-1, 1]) {
      const len = lenBase * (0.84 + rand() * 0.28);
      const spread = 1.02 - t * 0.34 + (rand() - 0.5) * 0.14;
      const dx = Math.sin(spread) * len * side;
      const dyUp = Math.cos(spread) * len * 0.78; // monte vers la pointe de la fronde
      const tipX = baseX + dx;
      const tipY = baseY - dyUp + len * 0.16; // légère retombée naturelle des pointes
      const midX = baseX + dx * 0.56;
      const midY = baseY - dyUp * 0.68 - len * 0.06;
      const wMax = 4.8 + prof * 4.4 * (0.85 + rand() * 0.3);

      const light = 25 + rand() * 15 + (side > 0 ? 3 : -2) + (1 - Math.abs(t - 0.4)) * 4;
      const hue = 96 + rand() * 20;
      const colFill = `hsl(${hue.toFixed(0)}, ${(42 + rand() * 12).toFixed(0)}%, ${light.toFixed(0)}%)`;
      const colDark = `hsl(${(hue + 4).toFixed(0)}, 48%, ${(light * 0.74).toFixed(0)}%)`;

      ctx.fillStyle = colFill;
      ctx.beginPath();
      ctx.moveTo(baseX, baseY - wMax * 0.8);
      ctx.quadraticCurveTo(midX, midY - wMax * 0.75, tipX, tipY);
      ctx.quadraticCurveTo(midX + side * wMax * 0.6, midY + wMax * 0.6, baseX, baseY + wMax * 0.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = colDark;
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.quadraticCurveTo(midX, midY + wMax * 0.3, tipX, tipY);
      ctx.quadraticCurveTo(midX - side * wMax * 0.2, midY + wMax * 0.5, baseX, baseY + wMax * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      if (i % 2 === 0) {
        ctx.strokeStyle = 'rgba(208,234,125,0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(baseX, baseY);
        ctx.quadraticCurveTo(midX, midY, tipX, tipY);
        ctx.stroke();
      }
    }
  }
  return c;
}

/** Fronde de fougère tropicale : base en BAS du canvas (v=0), pointe en HAUT (v=1). */
function drawFernFrondTexture() {
  const rand = createRandom(932);
  const W = 256, H = 512;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const py = (t) => (H - 10) - t * (H - 20);
  const sx = (t) => W * 0.5 + Math.sin(t * 4) * 4;
  ctx.strokeStyle = '#517E2D';
  for (let s = 0; s < 24; s++) {
    const t0 = s / 24, t1 = (s + 1) / 24;
    ctx.lineWidth = 5 * (1 - t0 * 0.8);
    ctx.beginPath();
    ctx.moveTo(sx(t0), py(t0));
    ctx.lineTo(sx(t1), py(t1));
    ctx.stroke();
  }

  const pairs = 32;
  for (let i = 1; i <= pairs; i++) {
    const t = i / (pairs + 1);
    const bx = sx(t);
    const by = py(t);
    const prof = Math.sin(Math.PI * Math.pow(t, 0.75)) * (1 - t * 0.25);
    const lenB = 10 + prof * 96;

    for (const side of [-1, 1]) {
      const len = lenB * (0.86 + rand() * 0.24);
      const tipX = bx + side * len;
      const tipY = by - len * (0.26 + t * 0.2);
      const midX = bx + side * len * 0.5;
      const midY = by - len * 0.18;
      const w = 5.5 + prof * 10;
      const light = 30 + rand() * 14 + (1 - t) * 4;
      const hue = 92 + rand() * 20;

      ctx.fillStyle = `hsl(${hue.toFixed(0)}, 50%, ${light.toFixed(0)}%)`;
      ctx.beginPath();
      ctx.moveTo(bx, by - 2);
      ctx.bezierCurveTo(midX, midY - w * 0.95, tipX - side * len * 0.2, tipY - w * 0.5, tipX, tipY);
      ctx.bezierCurveTo(tipX - side * len * 0.2, tipY + w * 0.55, midX + side * 2, midY + w * 0.8, bx, by + 2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(214,246,156,0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(midX, midY - w * 0.2, tipX - side * 2, tipY);
      ctx.stroke();
    }
  }
  return c;
}

function drawLeafPath(ctx, len, wid, bend = 0.12) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.25, -wid * 0.95 + bend * len, len * 0.72, -wid * 0.85 + bend * len, len, 0);
  ctx.bezierCurveTo(len * 0.72, wid * 0.85 + bend * len, len * 0.25, wid * 0.95 + bend * len, 0, 0);
  ctx.closePath();
  ctx.fill();
}

/** Touffe d'arbuste tropical : ancrée en BAS du canvas (v=0), feuilles vers le haut (v=1). */
function drawLeafClusterTexture() {
  const rand = createRandom(955);
  const W = 512, H = 512;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const ax = 256, ay = 500;
  // Tiges fines ramifiées visibles au cœur de l'arbuste
  ctx.strokeStyle = '#4A3B20';
  ctx.lineCap = 'round';
  for (let b = 0; b < 16; b++) {
    const a = -Math.PI / 2 + (rand() - 0.5) * 2.2;
    const l = 170 + rand() * 190;
    ctx.lineWidth = 3 + rand() * 3;
    ctx.beginPath();
    ctx.moveTo(ax + (rand() - 0.5) * 40, ay);
    ctx.quadraticCurveTo(ax + Math.cos(a) * l * 0.4, ay + Math.sin(a) * l * 0.55, ax + Math.cos(a) * l, ay + Math.sin(a) * l);
    ctx.stroke();
  }

  // 3 strates de feuilles du plus sombre (profondeur) au plus clair (soleil)
  const strata = [
    { n: 105, L: [28, 48], W: [16, 27], lMin: 15, lMax: 23, hMin: 108, hMax: 126, rOut: 85, rIn: 15 },
    { n: 130, L: [30, 52], W: [17, 30], lMin: 22, lMax: 32, hMin: 102, hMax: 124, rOut: 170, rIn: 10 },
    { n: 100, L: [28, 48], W: [15, 27], lMin: 31, lMax: 42, hMin: 94, hMax: 116, rOut: 230, rIn: 14 },
  ];

  strata.forEach((s, si) => {
    for (let i = 0; i < s.n; i++) {
      const a = -Math.PI / 2 + (rand() - 0.5) * (si === 0 ? 2.8 : 2.55);
      const dist = s.rIn + rand() * s.rOut * 0.55;
      const lx = ax + Math.cos(a) * dist + (rand() - 0.5) * 90;
      const ly = ay + Math.sin(a) * (dist + 50 + rand() * 90) - (si === 2 ? 25 : 0);
      // Orienter les feuilles vers l'extérieur du centre de la touffe
      const dirAngle = Math.atan2(ly - ay, lx - ax) * 0.72 + (-Math.PI / 2) * 0.28 + (rand() - 0.5) * 1.1;
      const len = s.L[0] + rand() * (s.L[1] - s.L[0]);
      const wid = s.W[0] + rand() * (s.W[1] - s.W[0]);
      const light = s.lMin + rand() * (s.lMax - s.lMin);
      const hue = s.hMin + rand() * (s.hMax - s.hMin);

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(dirAngle);
      ctx.fillStyle = `hsl(${hue.toFixed(0)}, ${(42 + rand() * 14).toFixed(0)}%, ${light.toFixed(0)}%)`;
      drawLeafPath(ctx, len, wid, (rand() - 0.5) * 0.28);

      // Nervure centrale claire
      ctx.strokeStyle = `hsla(${(hue - 8).toFixed(0)}, 50%, ${(light + 15).toFixed(0)}%, 0.5)`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(2, 0);
      ctx.quadraticCurveTo(len * 0.5, 1, len * 0.88, 0);
      ctx.stroke();

      // Reflet brillant sur le dessus de la feuille
      ctx.fillStyle = 'rgba(235,255,195,0.11)';
      ctx.beginPath();
      ctx.moveTo(len * 0.1, -wid * 0.2);
      ctx.quadraticCurveTo(len * 0.45, -wid * 0.6, len * 0.75, -wid * 0.1);
      ctx.quadraticCurveTo(len * 0.45, -wid * 0.15, len * 0.1, -wid * 0.05);
      ctx.fill();
      ctx.restore();
    }
  });
  return c;
}

/** Plumeau de feuilles de bambou : branches fines fines (brins lancéolés), origine en bas (v=0). */
function drawBambooSprayTexture() {
  const rand = createRandom(988);
  const W = 512, H = 512;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  // Plusieurs rameaux partant du bas-centre vers le haut, puis feuilles lancéolées le long de chaque rameau
  const branches = 8;
  for (let b = 0; b < branches; b++) {
    const baseX = 256 + (rand() - 0.5) * 60;
    const baseY = 505;
    const angle = -Math.PI / 2 + ((b / (branches - 1)) - 0.5) * 1.95 + (rand() - 0.5) * 0.2;
    const len = 290 + rand() * 175;
    const tipX = baseX + Math.cos(angle) * len;
    const tipY = baseY + Math.sin(angle) * len;
    const ctrlX = baseX + Math.cos(angle - 0.25) * len * 0.6;
    const ctrlY = baseY + Math.sin(angle - 0.25) * len * 0.5;

    ctx.strokeStyle = b % 2 === 0 ? '#47632B' : '#3A5624';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
    ctx.stroke();

    const leaves = 15;
    for (let k = 0; k < leaves; k++) {
      const t = 0.12 + (k / leaves) * 0.88;
      // Point le long de la courbe de Bézier quadratique
      const mt = 1 - t;
      const lx = mt * mt * baseX + 2 * mt * t * ctrlX + t * t * tipX;
      const ly = mt * mt * baseY + 2 * mt * t * ctrlY + t * t * tipY;
      const tangent = Math.atan2(
        2 * mt * (ctrlY - baseY) + 2 * t * (tipY - ctrlY),
        2 * mt * (ctrlX - baseX) + 2 * t * (tipX - ctrlX)
      );
      for (const side of [-1, 1]) {
        if (rand() < 0.15) continue; // quelques trous naturels dans la feuille
        const leafAng = tangent + side * (0.52 + rand() * 0.55) - 0.1;
        const lLen = (66 + rand() * 54) * (1 - t * 0.38);
        const lWid = 8 + rand() * 6;
        const hue = 92 + rand() * 28;
        const light = 26 + rand() * 20;

        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(leafAng);
        // Feuille de bambou étroite à pointe fine, légèrement retombante
        ctx.fillStyle = `hsl(${hue.toFixed(0)}, ${(40 + rand() * 16).toFixed(0)}%, ${light.toFixed(0)}%)`;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(lLen * 0.28, -lWid * 1.1, lLen * 0.72, -lWid * 0.7 + lLen * 0.08, lLen, lLen * 0.11);
        ctx.bezierCurveTo(lLen * 0.72, lWid * 0.85 + lLen * 0.07, lLen * 0.28, lWid * 1.05, 0, 0);
        ctx.fill();
        ctx.strokeStyle = `hsla(95, 40%, ${(light + 18).toFixed(0)}%, 0.38)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(lLen * 0.5, lLen * 0.03, lLen * 0.92, lLen * 0.1);
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  return c;
}

/* ------------------------------------------------------------------ */
/* HALOS, OMBRES DE CONTACT, LUMIÈRE CHAUDE, FUMÉE, BRAISES            */
/* ------------------------------------------------------------------ */
function drawGlow() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,250,230,1)');
  g.addColorStop(0.16, 'rgba(255,228,165,0.75)');
  g.addColorStop(0.42, 'rgba(255,185,85,0.26)');
  g.addColorStop(1, 'rgba(255,150,50,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return c;
}

function drawShadowAO() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,0.62)');
  g.addColorStop(0.42, 'rgba(0,0,0,0.4)');
  g.addColorStop(0.74, 'rgba(0,0,0,0.14)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return c;
}

function drawWarmPool() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,215,135,0.95)');
  g.addColorStop(0.35, 'rgba(255,175,80,0.45)');
  g.addColorStop(0.7, 'rgba(255,140,50,0.12)');
  g.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return c;
}

function drawSmoke() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(240,236,228,0.46)');
  g.addColorStop(0.45, 'rgba(225,218,205,0.22)');
  g.addColorStop(1, 'rgba(210,205,195,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return c;
}

function drawEmbers() {
  const rand = createRandom(808);
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#E85A14';
  ctx.fillRect(0, 0, 512, 512);
  // Fissures incandescentes chaudes en fond + charbons sombres posés dessus pour créer un vrai réseau de braises
  for (let i = 0; i < 320; i++) {
    const x = rand() * 512, y = rand() * 512, r = 4 + rand() * 14;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r * 1.6);
    g.addColorStop(0, rand() > 0.35 ? '#FFD36A' : '#FF9A28');
    g.addColorStop(1, 'rgba(255,78,14,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, Math.PI * 2); ctx.fill();
  }
  // Gros charbons irréguliers qui ne laissent briller l'orange qu'entre les morceaux
  for (let i = 0; i < 340; i++) {
    const x = rand() * 512, y = rand() * 512;
    const rx = 14 + rand() * 22, ry = 10 + rand() * 18;
    const shade = 22 + Math.floor(rand() * 22);
    ctx.fillStyle = `rgb(${shade + 8},${shade},${shade - 3})`;
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 5) {
      const rr = (a % (Math.PI / 2) === 0 ? 1.08 : 0.86) * (0.85 + rand() * 0.3);
      const px = x + Math.cos(a) * rx * rr, py = y + Math.sin(a) * ry * rr;
      if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  return c;
}

/** Petite texture équirectangulaire procédurale pour l'environnement PMREM (reflets PBR réalistes). */
export function createEnvEquirectTexture() {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#3D86C4');
  g.addColorStop(0.34, '#9CD0E8');
  g.addColorStop(0.5, '#F4E4C6');
  g.addColorStop(0.58, '#B69768');
  g.addColorStop(1, '#6E5638');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Halo solaire chaud à gauche et points chauds de suspensions au plafond
  const sun = ctx.createRadialGradient(120, 78, 2, 120, 78, 48);
  sun.addColorStop(0, 'rgba(255,255,240,1)');
  sun.addColorStop(0.35, 'rgba(255,232,170,0.6)');
  sun.addColorStop(1, 'rgba(255,210,130,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 512, 256);

  for (const [x, y, r] of [[220, 44, 26], [340, 52, 30], [440, 40, 24]]) {
    const warm = ctx.createRadialGradient(x, y, 1, x, y, r);
    warm.addColorStop(0, 'rgba(255,200,110,0.95)');
    warm.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = warm;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return finishTexture(c, { wrap: true });
}

/** Jeu complet de textures procédurales PBR (canvas, aucun asset externe). */
export function createTextureSet() {
  const thatchC = drawThatch();
  const thatchUnderC = drawThatchUnder();
  const woodC = drawWood('#8D5E31', '#543213', '#BC8A50', 11);
  const woodLightC = drawWood('#B98448', '#7B4F23', '#DBAF74', 19);
  const woodDarkC = drawWood('#5C3A20', '#331C0C', '#835A33', 29);
  const slabTopC = drawWoodSlabTop();
  const barkC = drawWood('#59483A', '#33271D', '#7F6C58', 33);
  const bambooPoleC = drawBambooPole('#9D854F', '#C2A96E', '#5E4B27', '#E5D3A0', 303);
  const bambooBrownC = drawBambooPole('#6E4F2A', '#937043', '#3F2B14', '#C9A56D', 321);
  const slatsC = drawBambooSlats();
  const slateC = drawSlate();
  const sandC = drawSand();
  const rattanC = drawRattan();
  const fabricC = drawRedFabric();
  const lanternC = drawLantern();
  const stoneC = drawStone();
  const brickC = drawBrickClay();

  return {
    thatch: finishTexture(thatchC, { repeat: [1, 1] }),
    thatchNormal: finishTexture(makeNormalFromCanvas(thatchC, 3.4), { repeat: [1, 1], srgb: false }),
    thatchUnder: finishTexture(thatchUnderC, { repeat: [1, 1] }),
    thatchUnderNormal: finishTexture(makeNormalFromCanvas(thatchUnderC, 2.2), { repeat: [1, 1], srgb: false }),
    thatchFringe: finishTexture(drawThatchFringe(), { repeat: [1, 1], wrap: true }),
    wood: finishTexture(woodC, { repeat: [2, 2] }),
    woodNormal: finishTexture(makeNormalFromCanvas(woodC, 1.35), { repeat: [2, 2], srgb: false }),
    woodLight: finishTexture(woodLightC, { repeat: [1, 1] }),
    woodLightNormal: finishTexture(makeNormalFromCanvas(woodLightC, 1.2), { repeat: [1, 1], srgb: false }),
    woodDark: finishTexture(woodDarkC, { repeat: [2, 2] }),
    woodDarkNormal: finishTexture(makeNormalFromCanvas(woodDarkC, 1.2), { repeat: [2, 2], srgb: false }),
    woodSlabTop: finishTexture(slabTopC, { repeat: [1, 1] }),
    woodSlabNormal: finishTexture(makeNormalFromCanvas(slabTopC, 1.15), { repeat: [1, 1], srgb: false }),
    bark: finishTexture(barkC, { repeat: [4, 1] }),
    barkNormal: finishTexture(makeNormalFromCanvas(barkC, 2.4), { repeat: [4, 1], srgb: false }),
    bambooPole: finishTexture(bambooPoleC, { repeat: [1, 3] }),
    bambooNormal: finishTexture(makeNormalFromCanvas(bambooPoleC, 2.4), { repeat: [1, 3], srgb: false }),
    bambooBrown: finishTexture(bambooBrownC, { repeat: [1, 3] }),
    bambooBrownNormal: finishTexture(makeNormalFromCanvas(bambooBrownC, 2.0), { repeat: [1, 3], srgb: false }),
    bambooSlats: finishTexture(slatsC, { repeat: [1, 1] }),
    bambooSlatsNormal: finishTexture(makeNormalFromCanvas(slatsC, 2.4), { repeat: [1, 1], srgb: false }),
    mural: finishTexture(drawBambooMural(), { repeat: [1, 1] }),
    fishGrill: finishTexture(drawFishSkinGrill(), { repeat: [1, 1] }),
    barNiche: finishTexture(drawBarNicheBack(), { repeat: [1, 1] }),
    cityBlock: finishTexture(drawCityBlock(), { repeat: [1, 1] }),
    slate: finishTexture(slateC, { repeat: [6, 17] }),
    slateNormal: finishTexture(makeNormalFromCanvas(slateC, 2.2), { repeat: [6, 17], srgb: false }),
    sand: finishTexture(sandC, { repeat: [28, 32] }),
    sandNormal: finishTexture(makeNormalFromCanvas(sandC, 1.6), { repeat: [28, 32], srgb: false }),
    stone: finishTexture(stoneC, { repeat: [2, 2] }),
    stoneNormal: finishTexture(makeNormalFromCanvas(stoneC, 1.8), { repeat: [2, 2], srgb: false }),
    brick: finishTexture(brickC, { repeat: [1, 1] }),
    brickNormal: finishTexture(makeNormalFromCanvas(brickC, 1.4), { repeat: [1, 1], srgb: false }),
    fabric: finishTexture(fabricC, { repeat: [1, 1] }),
    fabricNormal: finishTexture(makeNormalFromCanvas(fabricC, 1.1), { repeat: [1, 1], srgb: false }),
    rattan: finishTexture(rattanC, { repeat: [3, 2] }),
    rattanNormal: finishTexture(makeNormalFromCanvas(rattanC, 2.6), { repeat: [3, 2], srgb: false }),
    lanternTex: finishTexture(lanternC, { repeat: [2, 1] }),
    lanternNormal: finishTexture(makeNormalFromCanvas(lanternC, 1.8), { repeat: [2, 1], srgb: false }),
    barrel: finishTexture(drawCoffeeBarrel(), { repeat: [1, 1] }),
    menuBoard: finishTexture(drawMenuBoard(), { repeat: [1, 1] }),
    signFace: finishTexture(drawSignCanvas(), { repeat: [1, 1], wrap: false }),
    glow: finishTexture(drawGlow(), { repeat: [1, 1], wrap: false }),
    smoke: finishTexture(drawSmoke(), { repeat: [1, 1], wrap: false }),
    embers: finishTexture(drawEmbers(), { repeat: [2, 1] }),
    shadowAO: finishTexture(drawShadowAO(), { repeat: [1, 1], wrap: false }),
    warmPool: finishTexture(drawWarmPool(), { repeat: [1, 1], wrap: false }),
    // Feuillages (ClampToEdge pour ne jamais répéter une feuille au-delà de sa marge alpha)
    palmFrondTex: finishTexture(drawPalmFrondTexture(), { wrap: false }),
    fernFrondTex: finishTexture(drawFernFrondTexture(), { wrap: false }),
    leafClusterTex: finishTexture(drawLeafClusterTexture(), { wrap: false }),
    bambooSprayTex: finishTexture(drawBambooSprayTexture(), { wrap: false }),
  };
}

/** Conserve l'ancienne fonction utilitaire (compatibilité éventuelle). */
export function drawDelmarLogoOnCanvas(ctx, size, { withPhone = true } = {}) {
  const s = size / 240;
  ctx.save();
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#BFD9E3';
  ctx.beginPath();
  ctx.arc(120 * s, 120 * s, 120 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
