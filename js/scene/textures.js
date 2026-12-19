import * as THREE from '../vendor/three.module.min.js';

/** Lightweight, repeatable canvas textures keep the scene self-contained and fast. */
const SIZE = 512;
let seed = 14721;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

function canvasTexture(canvas, { repeat = [1, 1], color = true } = {}) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  const isPowerOfTwo = (value) => (value & (value - 1)) === 0;
  const canRepeat = isPowerOfTwo(canvas.width) && isPowerOfTwo(canvas.height);
  texture.wrapS = texture.wrapT = canRepeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (canRepeat) texture.repeat.set(...repeat);
  else { texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter; texture.magFilter = THREE.LinearFilter; }
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function makeCanvas(width = SIZE, height = SIZE) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d', { alpha: true })];
}

function addGrain(ctx, width, height, count = 13000, light = 'rgba(255,255,255,.045)', dark = 'rgba(0,0,0,.045)') {
  for (let i = 0; i < count; i += 1) {
    ctx.fillStyle = random() > .5 ? light : dark;
    const s = random() > .95 ? 2 : 1;
    ctx.fillRect(random() * width, random() * height, s, s);
  }
}

export function createMetalTexture() {
  const [canvas, ctx] = makeCanvas(512, 512);
  const gradient = ctx.createLinearGradient(0, 0, 512, 0);
  gradient.addColorStop(0, '#25292a'); gradient.addColorStop(.45, '#343838'); gradient.addColorStop(1, '#202526');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 32) {
    ctx.fillStyle = 'rgba(0,0,0,.11)'; ctx.fillRect(x, 0, 2, 512);
    ctx.fillStyle = 'rgba(255,255,255,.055)'; ctx.fillRect(x + 3, 0, 1, 512);
    for (let y = 10; y < 512; y += 58) {
      ctx.fillStyle = 'rgba(255,255,255,.045)'; ctx.fillRect(x + 1, y, 30, 1);
    }
  }
  addGrain(ctx, 512, 512, 10000, 'rgba(255,255,255,.025)', 'rgba(0,0,0,.035)');
  return canvasTexture(canvas, { repeat: [2, 1] });
}

export function createTileTexture() {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#d8ccb6'; ctx.fillRect(0, 0, 512, 512);
  const tile = 128;
  for (let y = 0; y < 512; y += tile) for (let x = 0; x < 512; x += tile) {
    const palette = ['#e7ddcb', '#c9c0b1', '#afbfbb', '#dec9aa', '#c8d0c7'];
    ctx.fillStyle = palette[(Math.floor(x / tile) * 3 + Math.floor(y / tile)) % palette.length];
    ctx.fillRect(x + 3, y + 3, tile - 6, tile - 6);
    ctx.strokeStyle = 'rgba(77,69,57,.22)'; ctx.lineWidth = 2; ctx.strokeRect(x + 4, y + 4, tile - 8, tile - 8);
    ctx.save(); ctx.translate(x + tile / 2, y + tile / 2); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = 'rgba(92,115,106,.22)'; ctx.fillRect(-tile * .22, -tile * .22, tile * .44, tile * .44);
    ctx.fillStyle = 'rgba(231,222,200,.7)'; ctx.fillRect(-tile * .13, -tile * .13, tile * .26, tile * .26);
    ctx.strokeStyle = 'rgba(104,91,72,.2)'; ctx.lineWidth = 2; ctx.strokeRect(-tile * .33, -tile * .33, tile * .66, tile * .66);
    ctx.restore();
  }
  addGrain(ctx, 512, 512, 4500, 'rgba(255,255,255,.08)', 'rgba(55,43,30,.035)');
  return canvasTexture(canvas, { repeat: [3, 2] });
}

export function createWoodTexture() {
  const [canvas, ctx] = makeCanvas(1024, 512);
  const base = ctx.createLinearGradient(0, 0, 0, 512);
  base.addColorStop(0, '#533b2e'); base.addColorStop(.45, '#654a37'); base.addColorStop(1, '#3a2b24');
  ctx.fillStyle = base; ctx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 250; i += 1) {
    const y = random() * 512;
    ctx.beginPath(); ctx.moveTo(0, y);
    for (let x = 0; x <= 1024; x += 48) ctx.lineTo(x, y + Math.sin((x + i * 13) * .014) * (2 + random() * 5));
    ctx.strokeStyle = i % 5 === 0 ? 'rgba(209,166,116,.15)' : 'rgba(15,9,7,.13)';
    ctx.lineWidth = random() * 2 + .4; ctx.stroke();
  }
  for (let i = 0; i < 17; i += 1) {
    const x = random() * 1024, y = random() * 512;
    ctx.beginPath(); ctx.ellipse(x, y, 15 + random() * 35, 2 + random() * 5, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(19,11,7,.17)'; ctx.lineWidth = 2; ctx.stroke();
  }
  addGrain(ctx, 1024, 512, 9000, 'rgba(255,255,255,.025)', 'rgba(0,0,0,.035)');
  return canvasTexture(canvas, { repeat: [2, 1] });
}

export function createPlasterTexture() {
  const [canvas, ctx] = makeCanvas();
  const wall = ctx.createLinearGradient(0, 0, 0, 512);
  wall.addColorStop(0, '#d4c3a7'); wall.addColorStop(.52, '#e6d6bd'); wall.addColorStop(1, '#c9b99f');
  ctx.fillStyle = wall; ctx.fillRect(0, 0, 512, 512);
  addGrain(ctx, 512, 512, 19000, 'rgba(255,255,255,.075)', 'rgba(91,69,42,.075)');
  return canvasTexture(canvas, { repeat: [2, 1] });
}

export function createGrassTexture() {
  const [canvas, ctx] = makeCanvas();
  ctx.fillStyle = '#55724d'; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 24000; i += 1) {
    const x = random() * 512, y = random() * 512;
    const color = ['#415d42', '#638153', '#75865a', '#496447', '#809066'][Math.floor(random() * 5)];
    ctx.strokeStyle = color; ctx.lineWidth = random() * 1.5 + .3;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (random() - .5) * 3, y - random() * 5); ctx.stroke();
  }
  return canvasTexture(canvas, { repeat: [16, 12] });
}

export function createConcreteTexture() {
  const [canvas, ctx] = makeCanvas();
  ctx.fillStyle = '#9b9b91'; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 170; i += 1) {
    const x = random() * 512, y = random() * 512, r = random() * 22 + 2;
    ctx.fillStyle = random() > .5 ? 'rgba(255,255,255,.05)' : 'rgba(30,35,31,.05)';
    ctx.beginPath(); ctx.ellipse(x, y, r, r * (.25 + random() * .5), random(), 0, Math.PI * 2); ctx.fill();
  }
  addGrain(ctx, 512, 512, 10000, 'rgba(255,255,255,.04)', 'rgba(0,0,0,.04)');
  return canvasTexture(canvas, { repeat: [5, 5] });
}

export function createLogoTexture() {
  const [canvas, ctx] = makeCanvas(1024, 360);
  ctx.clearRect(0, 0, 1024, 360); ctx.textAlign = 'center'; ctx.fillStyle = '#fffaf0';
  ctx.shadowColor = 'rgba(15,12,9,.28)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2;
  ctx.font = 'italic 150px Pacifico, cursive'; ctx.fillText('Coffee', 512, 184);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.font = '600 31px "DM Sans", sans-serif'; ctx.letterSpacing = '10px';
  ctx.fillText('CONTAINER', 512, 237); ctx.letterSpacing = '0px';
  return canvasTexture(canvas);
}

export function createMenuTexture() {
  const [canvas, ctx] = makeCanvas(512, 760);
  ctx.fillStyle = '#f4eddf'; ctx.fillRect(0, 0, 512, 760);
  ctx.strokeStyle = '#a08357'; ctx.lineWidth = 5; ctx.strokeRect(15, 15, 482, 730);
  ctx.textAlign = 'center'; ctx.fillStyle = '#26352c'; ctx.font = 'italic 58px Pacifico, cursive'; ctx.fillText('Coffee', 256, 104);
  ctx.font = '600 19px "DM Sans", sans-serif'; ctx.fillText('CONTAINER', 256, 137);
  ctx.strokeStyle = '#b99a6b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(65, 168); ctx.lineTo(447, 168); ctx.stroke();
  const rows = ['CAFÉ DU JOUR', 'EXPRESSO', 'CAPPUCCINO', 'DOUCEURS'];
  ctx.textAlign = 'left'; ctx.fillStyle = '#645947'; ctx.font = '600 19px "DM Sans", sans-serif';
  rows.forEach((label, index) => { const y = 235 + index * 100; ctx.fillText(label, 64, y); ctx.fillStyle = '#bc9e70'; ctx.fillRect(64, y + 20, 384, 1); ctx.fillStyle = '#645947'; });
  ctx.textAlign = 'center'; ctx.font = 'italic 17px Georgia'; ctx.fillStyle = '#8b775b'; ctx.fillText('Un instant rien qu’à vous.', 256, 670);
  addGrain(ctx, 512, 760, 12000, 'rgba(255,255,255,.08)', 'rgba(81,66,42,.035)');
  return canvasTexture(canvas);
}

export function createTextureSet() {
  return {
    metal: createMetalTexture(),
    tile: createTileTexture(),
    wood: createWoodTexture(),
    plaster: createPlasterTexture(),
    grass: createGrassTexture(),
    concrete: createConcreteTexture(),
    logo: createLogoTexture(),
    menu: createMenuTexture()
  };
}

const PAPER_STYLES = {
  cream: { base: '#eee2c8', edge: '#b6a483', tape: 'rgba(231,205,157,.72)' },
  pastel: { base: '#e8d8df', edge: '#c3a9b5', tape: 'rgba(241,213,193,.78)' },
  noir: { base: '#252626', edge: '#bd9c65', tape: 'rgba(225,198,143,.64)' },
  vintage: { base: '#d9bd8b', edge: '#a17b4e', tape: 'rgba(226,203,160,.68)' }
};

/** Render a note to a high-resolution canvas; persisted notes store only text/style data. */
export function createPaperTexture(note, preview = false) {
  const [canvas, ctx] = makeCanvas(768, 960);
  const palette = PAPER_STYLES[note.style] || PAPER_STYLES.cream;
  ctx.fillStyle = palette.base; ctx.fillRect(0, 0, 768, 960);
  if (note.style === 'noir') {
    ctx.strokeStyle = 'rgba(221,190,126,.32)'; ctx.lineWidth = 4; ctx.strokeRect(34, 34, 700, 892);
    ctx.fillStyle = 'rgba(217,180,125,.18)'; ctx.fillRect(55, 79, 658, 2);
  } else if (note.style === 'pastel') {
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(0, 0, 768, 37);
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(0, 0, 24, 960);
  } else if (note.style === 'vintage') {
    ctx.strokeStyle = 'rgba(103,72,39,.23)'; ctx.lineWidth = 3; ctx.strokeRect(26, 26, 716, 908);
    ctx.fillStyle = 'rgba(112,76,41,.08)'; ctx.beginPath(); ctx.ellipse(600, 790, 100, 33, -.35, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.strokeStyle = 'rgba(113,89,52,.19)'; ctx.lineWidth = 2; ctx.strokeRect(27, 27, 714, 906);
  }
  addGrain(ctx, 768, 960, 24000, 'rgba(255,255,255,.075)', 'rgba(55,37,20,.045)');
  // A tiny translucent tape strip gives the note a tactile, handmade finish.
  ctx.save(); ctx.translate(384, 27); ctx.rotate((random() - .5) * .055);
  ctx.fillStyle = palette.tape; ctx.fillRect(-99, -17, 198, 38); ctx.restore();
  ctx.fillStyle = note.ink || '#273548';
  ctx.font = note.font === 'hand' ? 'italic 36px "DM Serif Display", Georgia, serif' : '500 31px "DM Sans", sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  const maxWidth = 598, lineHeight = note.font === 'hand' ? 51 : 45;
  const words = String(note.message || '').split(/\s+/); let line = ''; let y = 205;
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) { ctx.fillText(line, 83, y); y += lineHeight; line = word; }
    else line = candidate;
    if (y > 815) break;
  }
  if (line && y <= 845) ctx.fillText(line, 83, y);
  ctx.textAlign = 'right'; ctx.fillStyle = note.style === 'noir' ? '#d7b676' : 'rgba(90,75,54,.56)';
  ctx.font = 'italic 22px "DM Serif Display", Georgia, serif'; ctx.fillText('un mot, tout simplement', 680, 890);
  const texture = canvasTexture(canvas);
  texture.anisotropy = 8;
  if (preview) texture.needsUpdate = true;
  return texture;
}
