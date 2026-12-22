import * as THREE from '../vendor/three.module.min.js';

/**
 * Helpers géométriques partagés (cache partagé : les géométries créées ici sont
 * dupliquées par le Batcher avant transformation, on ne les dispose donc jamais
 * pendant la construction du décor).
 */
const cache = new Map();

/** Boîte aux bords et angles arrondis (coussins, assises moulées, plateaux doux). */
export function getRoundedBox(w, h, d, r = 0.04, seg = 3) {
  const s = Math.max(2, Math.round(seg));
  const key = `rbox:${w.toFixed(3)}:${h.toFixed(3)}:${d.toFixed(3)}:${r.toFixed(3)}:${s}`;
  if (cache.has(key)) return cache.get(key);

  const radius = Math.min(r, w * 0.48, h * 0.48, d * 0.48);
  const hw = w / 2 - radius;
  const hh = h / 2 - radius;
  const hd = d / 2 - radius;
  const g = new THREE.BoxGeometry(w, h, d, s, Math.max(2, Math.min(s, 3)), s);
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ix = Math.max(-hw, Math.min(hw, x));
    const iy = Math.max(-hh, Math.min(hh, y));
    const iz = Math.max(-hd, Math.min(hd, z));
    v.set(x - ix, y - iy, z - iz);
    const len = v.length();
    if (len > 1e-6) {
      v.divideScalar(len);
      pos.setXYZ(i, ix + v.x * radius, iy + v.y * radius, iz + v.z * radius);
      nor.setXYZ(i, v.x, v.y, v.z);
    }
  }
  pos.needsUpdate = true;
  nor.needsUpdate = true;
  g.computeBoundingSphere();
  cache.set(key, g);
  return g;
}

/**
 * Ruban courbe le long de +X local, centré en Z, voûté puis retombant.
 * UV : u ∈ [0,1] à travers la largeur, v ∈ [0,1] de la base (attache) vers la pointe.
 * Coupe en V léger (fold) : les bords tombent un peu sous la nervure centrale.
 */
export function getCurvedRibbon({
  length = 3.4,
  width = 1.2,
  slope = 0.55,     // pente initiale vers le haut à la base
  tipDrop = 0.85,   // abaissement vertical de la pointe par rapport à l'attache
  fold = 0.22,      // profondeur du pli en V (fraction de la demi-largeur)
  curveZ = 0,       // courbure latérale douce (m)
  twist = 0,        // rotation progressive de section (rad)
  segsL = 8,
  segsW = 2,
  taper = 0,        // étrécissement géométrique (0 = rectangle pur laissé à la texture alpha)
} = {}) {
  const key = `ribbon:${[length, width, slope, tipDrop, fold, curveZ, twist, segsL, segsW, taper].map((v) => Number(v).toFixed(3)).join(':')}`;
  if (cache.has(key)) return cache.get(key);

  const cols = segsW + 1;
  const rows = segsL + 1;
  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);
  const indices = [];

  for (let i = 0; i <= segsL; i++) {
    const t = i / segsL;
    const xBase = length * (t - 0.06 * t * t);
    const ySpine = slope * length * t * (1 - t) * 0.85 + (-tipDrop) * t * t + slope * 0.15 * length * t;
    const zSpine = curveZ * Math.sin(Math.PI * t) * 0.4 + curveZ * t * t * 0.5;
    const halfW = (width / 2) * (1 - taper * Math.pow(t, 2));
    const tw = twist * t;
    const ct = Math.cos(tw), st = Math.sin(tw);

    for (let j = 0; j <= segsW; j++) {
      const u = j / segsW;
      const s = (u - 0.5) * 2; // -1 à +1
      const lz = s * halfW;
      const ly = -Math.abs(s) * halfW * fold;
      const ry = ly * ct - lz * st;
      const rz = ly * st + lz * ct;
      const idx = i * cols + j;
      positions[idx * 3] = xBase;
      positions[idx * 3 + 1] = ySpine + ry;
      positions[idx * 3 + 2] = zSpine + rz;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = t; // v = 0 à l'attache (bas de texture), v = 1 à la pointe (haut de texture)
    }
  }

  for (let i = 0; i < segsL; i++) {
    for (let j = 0; j < segsW; j++) {
      const a = i * cols + j;
      const b = i * cols + j + 1;
      const c = (i + 1) * cols + j;
      const d = (i + 1) * cols + j + 1;
      // Winding pour normale +Y (v deg croissant signifie ici sommet repere j croissant = +Z)
      indices.push(a, b, c, b, d, c);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  cache.set(key, g);
  return g;
}

/**
 * Quad (grille) exact d'un versant de toit entre (xTop,yTop) et (xBot,yBot),
 * étendu le long de Z de zMin à zMax.
 * UV : u = longueur le long de Z (en mètres / uvScale), v = distance le long du versant (en mètres / uvScale),
 * de sorte que la texture de chaume dont les tiges sont verticales (Y canvas) coule DU FAÎTE VERS L'ÉGOUT.
 * facingUp = false donne l'intrados (normale vers le bas de la salle).
 */
export function getSlopeSurface({
  xTop, yTop, xBot, yBot, zMin, zMax,
  uvScaleU = 3.2, uvScaleV = 2.4,
  facingUp = true,
  segsSlope = 12, segsZ = 24,
  waveAmp = 0.025,
} = {}) {
  const key = `slope:${[xTop, yTop, xBot, yBot, zMin, zMax, uvScaleU, uvScaleV, facingUp, segsSlope, segsZ, waveAmp].map((v) => Number(v).toFixed(3)).join(':')}`;
  if (cache.has(key)) return cache.get(key);

  const cols = segsZ + 1;
  const rows = segsSlope + 1;
  const pos = new Float32Array(rows * cols * 3);
  const uv = new Float32Array(rows * cols * 2);
  const idx = [];
  const slopeLen = Math.hypot(xBot - xTop, yBot - yTop);

  for (let i = 0; i <= segsSlope; i++) {
    const t = i / segsSlope; // 0 au faîtage, 1 à l'égout
    const px = xTop + (xBot - xTop) * t;
      const py = yTop + (yBot - yTop) * t + (facingUp ? 1 : -1) * waveAmp * Math.sin(t * 38.0);
    const v = ((1 - t) * slopeLen) / uvScaleV;
    for (let j = 0; j <= segsZ; j++) {
      const z = zMin + (zMax - zMin) * (j / segsZ);
      const k = i * cols + j;
      pos[k * 3] = px;
      pos[k * 3 + 1] = py;
      pos[k * 3 + 2] = z;
      uv[k * 2] = (z - zMin) / uvScaleU;
      uv[k * 2 + 1] = v;
    }
  }

  for (let i = 0; i < segsSlope; i++) {
    for (let j = 0; j < segsZ; j++) {
      const a = i * cols + j;
      const b = a + 1; // j+1 -> +Z
      const c = a + cols; // i+1 -> descend vers l'égout
      const d = c + 1;
      // En haut : normale vers le haut (vérifié par computeVertexNormals après ordre de sommets)
      idx.push(a, c, b, b, c, d);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();

  // S'assurer que la normale moyenne pointe dans le bon sens (facingUp -> +Y, sinon -Y)
  const n0 = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, 0);
  if ((facingUp && n0.y < 0) || (!facingUp && n0.y > 0)) {
    // Inverser le winding
    for (let k = 0; k < idx.length; k += 3) {
      const tmp = idx[k + 1];
      idx[k + 1] = idx[k + 2];
      idx[k + 2] = tmp;
    }
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  g.computeBoundingSphere();
  cache.set(key, g);
  return g;
}

/** Géométrie en triangles à partir d'un tableau de sommets position/uv (créé à la volée, à disposer par l'appelant). */
export function makeStripGeometry(pointsRows, uvRows, closedRowLoop = false) {
  // pointsRows : tableau de lignes de Vector3 (même longueur)
  const rows = pointsRows.length;
  const cols = pointsRows[0].length;
  const positions = [];
  const uvs = [];
  const idx = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = pointsRows[r][c];
      positions.push(p.x, p.y, p.z);
      uvs.push(uvRows[r][c][0], uvRows[r][c][1]);
    }
  }
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  void closedRowLoop;
  return g;
}

/**
 * Boîte via Batcher dont les UV sont proportionnés aux dimensions réelles (en mètres) :
 * évite les textures étirées ou répétées 200 fois sur de longues cloisons de bambou / bois.
 * uMeters / vMeters = taille d'une tuile de texture en mètres.
 */
export function addScaledBox(b, material, w, h, d, x, y, z, opts = {}, uMeters = 1.44, vMeters = 1.2) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  // BoxGeometry vertex groups par 4 : +X, -X (profondeur d en u, hauteur h en v), +Y, -Y (w en u, d en v), +Z, -Z (w en u, h en v)
  for (let face = 0; face < 6; face++) {
    let su, sv;
    if (face < 2) { su = d / uMeters; sv = h / vMeters; }
    else if (face < 4) { su = w / uMeters; sv = d / uMeters; }
    else { su = w / uMeters; sv = h / vMeters; }
    for (let k = 0; k < 4; k++) {
      const i = face * 4 + k;
      uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    }
  }
  b.add(g, material, x, y, z, opts);
  g.dispose();
  return b;
}

/** Triangle pignon dont les UV sont proportionnés en mètres pour clair-voie de bambou (normale ±Z selon ry). */
export function getGableTriangleGeo(halfWLeft, halfWRight, yBase, yPeak, uMeters = 1.44, vMeters = 1.2, flip = false) {
  // Sommets locaux : x dans [-halfWLeft, halfWRight] (centre au sommet x=0), y depuis yBase
  const pL = [-halfWLeft, yBase], pR = [halfWRight, yBase], pT = [0, yPeak];
  const verts = flip
    ? [[pL[0], pL[1], 0], [pT[0], pT[1], 0], [pR[0], pR[1], 0]]
    : [[pL[0], pL[1], 0], [pR[0], pR[1], 0], [pT[0], pT[1], 0]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts.flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(verts.map(([vx, vy]) => [vx / uMeters + 0.5, (vy - yBase) / vMeters]).flat(), 2));
  g.computeVertexNormals();
  return g;
}

/**
 * Toit à 4 pans (pyramide à pans trapèzes régulière) centré en X=0, Z=0.
 * Arêtes d'égout à y = yEave sur le carré [-hs, hs]^2 (aligné X/Z), sommet (0, yApex, 0).
 * UV en mètres compatibles avec drawThatch (stratégie v croissant vers le faîtage).
 */
export function getHipRoofGeometry(halfSide = 4, yEave = 3.0, yApex = 6.0, uvScaleU = 3.2, uvScaleV = 2.4, facingOut = true) {
  const key = `hip:${[halfSide, yEave, yApex, uvScaleU, uvScaleV, facingOut].map((v) => Number(v).toFixed(3)).join(':')}`;
  if (cache.has(key)) return cache.get(key);

  const h = halfSide;
  const corners = [
    [-h, yEave, h], [h, yEave, h], // sud (+Z)
    [h, yEave, -h], [-h, yEave, -h], // rotation sens ?
  ];
  // Réécrivons explicitement 4 côtés CCW vus de dessus : (+Z) puis (-X) puis (-Z) puis (+X)
  const ring = [
    [-h, yEave, h], [h, yEave, h],
    [h, yEave, h], [h, yEave, -h],
    [h, yEave, -h], [-h, yEave, -h],
    [-h, yEave, -h], [-h, yEave, h],
  ];
  void corners;
  const apex = [0, yApex, 0];
  const slopeLen = Math.hypot(h, yApex - yEave, h) * 0.7071; // distance arête médiane : hypothénuse droite

  // Longueur du versant au milieu d'un pan (méridienne) :
  const meridian = Math.hypot(h, yApex - yEave);
  void slopeLen;

  const pos = [];
  const uv = [];
  for (let f = 0; f < 4; f++) {
    const a = ring[f * 2];
    const b = ring[f * 2 + 1];
    // Vérifier normale : (b-a) x (apex-a) pour côté +Z (a=(-h,yE,h), b=(h,yE,h), apex=(0,yA,0)) :
    // (2h,0,0) x (h, dy, -h) = (0, 2h*h, 2h*dy) -> z composant 2h*(yApex-yEave) > 0 -> pointe +Z ! Correct pour +Z.
    const tri = facingOut ? [a, b, apex] : [a, apex, b];
    for (const p of tri) pos.push(p[0], p[1], p[2]);
    // UV : u proportionnel à position le long du pan depuis a, v = 0 à l'égout et meridian/uvScaleV au sommet
    const uA = f * 2.3; // décale les motifs d'un pan à l'autre pour casser répétition
    const uvTri = facingOut
      ? [[uA, 0], [uA + (2 * h) / uvScaleU, 0], [uA + h / uvScaleU, meridian / uvScaleV]]
      : [[uA, 0], [uA + h / uvScaleU, meridian / uvScaleV], [uA + (2 * h) / uvScaleU, 0]];
    for (const u of uvTri) uv.push(u[0], u[1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  cache.set(key, g);
  return g;
}

/**
 * Faisceau / boudin de chaume de faîtage cylindrique (orienté le long de l'axe donné),
 * UV de tiges bien proportionnées (stratification de tiges le long de la paille).
 */
export function addThatchRoll(b, material, cx, cy, cz, length, radius = 0.46, axis = 'z') {
  const g = new THREE.CylinderGeometry(radius * 0.96, radius * 0.96, length, 18, Math.max(4, Math.round(length / 2)), false);
  // Pour CylinderGeometry, v (0..1) court le long de la hauteur (axe de rotation) et u autour.
  // On veut que les tiges verticales (Y texture = v) s'enroulent autour du boudin -> permuter u et v !
  const uv = g.attributes.uv;
  const circ = 2 * Math.PI * radius;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, v * (length / (radius * 0.9)), u * (circ / 1.8));
  }
  if (axis === 'z') b.add(g, material, cx, cy, cz, { rx: Math.PI / 2 });
  else b.add(g, material, cx, cy, cz, { rz: Math.PI / 2 });
  g.dispose();
  return b;
}

export function disposeGeoHelpersCache() {
  for (const g of cache.values()) g.dispose();
  cache.clear();
}
