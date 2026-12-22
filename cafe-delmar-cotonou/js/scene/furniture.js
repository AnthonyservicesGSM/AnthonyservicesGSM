import * as THREE from '../vendor/three.module.min.js';
import { getRoundedBox } from './geoHelpers.js';

/** Cache de géométries réutilisées (clonées par le Batcher, ne pas disposer avant finalize). */
const geoCache = new Map();
function cached(key, build) {
  if (!geoCache.has(key)) geoCache.set(key, build());
  return geoCache.get(key);
}

/** Petit disque d'ombre douce posé sur le sol (ancre les meubles visuellement). */
function addGroundAO(b, m, rx, rz, x = 0, y = 0.004, z = 0) {
  const g = cached('aoDisc', () => new THREE.PlaneGeometry(1, 1));
  b.add(g, m.aoShadow, x, y, z, { rx: -Math.PI / 2, sx: rx * 2, sy: rz * 2, sz: 1 });
}

/* ------------------------------------------------------------------ */
/* TABLES EN TRANCHE DE BOIS BRUT (bords d'écorce + cernes)             */
/* ------------------------------------------------------------------ */
function getSlabParts(radius, thickness, seed = 1) {
  const key = `slab:${radius.toFixed(2)}:${thickness}:${seed}`;
  return cached(key, () => {
    const f = (th) => 1 + 0.055 * Math.sin(3 * th + seed * 1.7) + 0.035 * Math.cos(5 * th - seed);
    const segs = 32;
    const half = thickness / 2;

    const sidePos = [], sideUV = [], sideIdx = [];
    for (let i = 0; i <= segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      const fx = Math.cos(th) * radius * f(th);
      const fz = Math.sin(th) * radius * f(th);
      sidePos.push(fx, half, fz, fx * 0.985, -half, fz * 0.985);
      sideUV.push((i / segs) * 5, 1, (i / segs) * 5, 0);
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 2;
      sideIdx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
    }
    const sideGeo = new THREE.BufferGeometry();
    sideGeo.setAttribute('position', new THREE.Float32BufferAttribute(sidePos, 3));
    sideGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sideUV, 2));
    sideGeo.setIndex(sideIdx);
    sideGeo.computeVertexNormals();

    const rings = 1;
    const topPos = [0, half + 0.002, 0];
    const topUV = [0.5, 0.5];
    const topIdx = [];
    for (let r = 1; r <= rings; r++) {
      const rr = (r / rings) * radius;
      for (let i = 0; i <= segs; i++) {
        const th = (i / segs) * Math.PI * 2;
        const fx = Math.cos(th) * rr * f(th);
        const fz = Math.sin(th) * rr * f(th);
        const dome = (1 - (rr / radius) * (rr / radius)) * 0.005;
        topPos.push(fx, half + dome, fz);
        topUV.push(0.5 + fx / (2 * radius * 1.12), 0.5 + fz / (2 * radius * 1.12));
      }
    }
    const stride = segs + 1;
    for (let i = 0; i < segs; i++) topIdx.push(0, 1 + i + 1, 1 + i);
    for (let r = 1; r < rings; r++) {
      const base0 = 1 + (r - 1) * stride;
      const base1 = 1 + r * stride;
      for (let i = 0; i < segs; i++) {
        topIdx.push(base0 + i, base1 + i + 1, base1 + i);
        topIdx.push(base0 + i, base0 + i + 1, base1 + i + 1);
      }
    }
    const topGeo = new THREE.BufferGeometry();
    topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
    topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUV, 2));
    topGeo.setIndex(topIdx);
    topGeo.computeVertexNormals();

    return { sideGeo, topGeo };
  });
}

export function addLiveEdgeTable(b, m, { radius = 0.86, height = 0.76, legs = 'wood', seed = 1 } = {}) {
  const { sideGeo, topGeo } = getSlabParts(radius, 0.085, seed);
  b.add(sideGeo, m.bark, 0, height - 0.0425, 0);
  b.add(topGeo, m.slabTop, 0, height - 0.0425, 0);
  addGroundAO(b, m, radius * 1.05, radius * 1.05);

  if (legs === 'trunk') {
    // Tronc d'arbre naturel évasé sous la tranche de bois brut (photo grande-veranda-paillote.jpg)
    const trunkH = height - 0.08;
    b.cylinder(m.bark, radius * 0.32, radius * 0.42, trunkH, 0, trunkH / 2, 0, {}, 14);
  } else if (legs === 'wood' || legs === 'slab') {
    // Massifs pieds en grandes planches de bois brut (comme photo table-bois-chaises.jpg)
    for (const sx of [-1, 1]) {
      b.box(m.wood, 0.13, height - 0.06, radius * 1.12, sx * radius * 0.56, (height - 0.06) / 2, 0, {
        rz: -sx * 0.07,
      });
      b.box(m.woodDark, 0.15, 0.04, radius * 1.22, sx * radius * 0.56, 0.02, 0);
    }
    b.box(m.woodDark, radius * 1.05, 0.08, 0.09, 0, height - 0.16, 0);
  } else {
    b.cylinder(m.metalBlack, 0.08, 0.11, height - 0.08, 0, (height - 0.08) / 2, 0, {}, 12);
    b.box(m.metalBlack, radius * 1.1, 0.04, 0.06, 0, height - 0.09, 0);
    b.box(m.metalBlack, 0.06, 0.04, radius * 1.1, 0, height - 0.09, 0);
    b.box(m.metalBlack, radius * 0.85, 0.025, 0.05, 0, 0.03, 0);
    b.box(m.metalBlack, 0.05, 0.025, radius * 0.85, 0, 0.03, 0);
  }
}

/* ------------------------------------------------------------------ */
/* CHAISE TERRACOTTA MOULÉE (coque continue arrondie — photo 9)         */
/* ------------------------------------------------------------------ */
function getMoldedShellGeo() {
  return cached('moldedShellV2', () => {
    // Courbe profil (z, y) de l'avant de l'assise jusqu'au haut du dossier
    const prof = [
      [0.245, 0.425], [0.245, 0.443], [0.215, 0.448], [0.17, 0.446], [0.11, 0.438],
      [0.03, 0.434], [-0.05, 0.438], [-0.125, 0.448], [-0.175, 0.474], [-0.198, 0.52],
      [-0.215, 0.59], [-0.228, 0.665], [-0.235, 0.74], [-0.228, 0.81], [-0.212, 0.85],
    ];
    const rows = prof.length;
    const cols = 11;
    const positions = [];
    const indices = [];
    const thick = 0.024;

    // Deux peaux (intérieure + extérieure) reliées aux bords -> coque fermée lisse
    for (let side = 0; side < 2; side++) {
      for (let r = 0; r < rows; r++) {
        const [pz, py] = prof[r];
        // Largeur : assise ~0.44, dossier légèrement plus large au milieu, épaules arrondies en haut
        const t = r / (rows - 1);
        const backBlend = Math.min(1, Math.max(0, (t - 0.52) / 0.2));
        let halfW = 0.218 + backBlend * 0.018;
        // Arrondi des coins supérieurs et avant
        const topRound = Math.max(0, (t - 0.82) / 0.18);
        const frontRound = Math.max(0, (0.12 - t) / 0.12) * 0.4;
        halfW *= 1 - 0.26 * topRound * topRound - 0.15 * frontRound;

        const pzPrev = prof[Math.max(0, r - 1)][0];
        const pyPrev = prof[Math.max(0, r - 1)][1];
        const pzNext = prof[Math.min(rows - 1, r + 1)][0];
        const pyNext = prof[Math.min(rows - 1, r + 1)][1];
        const tz = pzNext - pzPrev;
        const ty = pyNext - pyPrev;
        const tl = Math.hypot(tz, ty) || 1;
        // Normale intérieure (face au corps assis : +Y sur l'assise, +Z sur le dossier)
        const nzN = ty / tl;
        const nyN = -tz / tl;
        const sideSign = side === 0 ? 0.5 : -0.5;

        for (let c = 0; c < cols; c++) {
          const s = (c / (cols - 1)) * 2 - 1;
          const x = s * halfW;
          const backAmt = Math.min(1, Math.max(0, (py - 0.48) / 0.3));
          const zCurve = s * s * (0.032 * backAmt + 0.006);
          const yCurve = s * s * (0.018 * (1 - backAmt));
          positions.push(
            x,
            py + yCurve + sideSign * thick * nyN,
            pz + zCurve + sideSign * thick * nzN
          );
        }
      }
    }

    const layerSize = rows * cols;
    // Face 0 = peau intérieure (dessus assise / face avant dossier, vers le haut et +Z)
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c;
        const b = a + 1;
        const d = (r + 1) * cols + c;
        const e = d + 1;
        // Indice c+1 va vers +X, r+1 va vers -Z : (b-a)=+X, (d-a)=-Z => cross(+X, -Z) = +Y !
        indices.push(a, b, d, b, e, d);
        // Face 1 = peau extérieure inversée
        const a2 = layerSize + a, b2 = layerSize + b, d2 = layerSize + d, e2 = layerSize + e;
        indices.push(a2, d2, b2, b2, d2, e2);
      }
    }
    // Liseré de bord tout autour (avant, arrière haut, gauche, droite)
    for (let c = 0; c < cols - 1; c++) {
      // Bord avant (r=0)
      const a = c, b = c + 1, a2 = layerSize + c, b2 = layerSize + c + 1;
      indices.push(a, a2, b, b, a2, b2);
      // Bord haut du dossier (r=rows-1)
      const r0 = (rows - 1) * cols;
      indices.push(r0 + c, r0 + c + 1, r0 + c + layerSize, r0 + c + 1, r0 + c + 1 + layerSize, r0 + c + layerSize);
    }
    for (let r = 0; r < rows - 1; r++) {
      // Bord gauche c=0 et bord droit c=cols-1
      const l0 = r * cols, l1 = (r + 1) * cols;
      indices.push(l0, l1, l0 + layerSize, l1, l1 + layerSize, l0 + layerSize);
      const r0 = r * cols + (cols - 1), r1 = (r + 1) * cols + (cols - 1);
      indices.push(r0, r0 + layerSize, r1, r1, r0 + layerSize, r1 + layerSize);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  });
}

export function addTerracottaChair(b, m, variant = 0) {
  const shellMat = variant % 2 === 0 ? m.terracotta : m.terracottaLight;
  b.add(getMoldedShellGeo(), shellMat, 0, 0, 0);

  // Pieds métalliques noirs fins évasés avec embouts caoutchouc (photo 9)
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    b.pole(m.metalBlack, sx * 0.17, 0.43, sz * 0.15, sx * 0.225, 0.015, sz * 0.225, 0.013, 6, 0.011);
  }
  // Traverses sous assise
  b.box(m.metalBlack, 0.37, 0.02, 0.02, 0, 0.41, -0.14);
  b.box(m.metalBlack, 0.37, 0.02, 0.02, 0, 0.41, 0.14);
  addGroundAO(b, m, 0.34, 0.34);
}

/* ------------------------------------------------------------------ */
/* CHAISE FIL DE FER NOIR À ASSISE ROUGE (photo 4)                     */
/* ------------------------------------------------------------------ */
export function addWireChair(b, m) {
  const cush = getRoundedBox(0.425, 0.07, 0.425, 0.028, 2);
  b.add(cush, m.redFabric, 0, 0.455, 0.01);
  b.box(m.metalBlack, 0.43, 0.022, 0.43, 0, 0.412, 0);

  // Pieds métalliques noirs filiformes (boîtes fines = même silhouette, bien moins de triangles)
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    b.box(m.metalBlack, 0.02, 0.42, 0.02, sx * 0.21, 0.205, sz * 0.21, { rz: -sx * 0.09, rx: sz * 0.1 });
  }

  // Dossier métallique noir à barreaux fins (profil des chaises de la véranda photo 4)
  const zMid = -0.225;
  b.box(m.metalBlack, 0.02, 0.46, 0.02, -0.205, 0.63, zMid, { rx: 0.12 });
  b.box(m.metalBlack, 0.02, 0.46, 0.02, 0.205, 0.63, zMid, { rx: 0.12 });
  b.box(m.metalBlack, 0.42, 0.02, 0.02, 0, 0.85, -0.248);
  for (let i = -3; i <= 3; i++) {
    b.box(m.metalBlack, 0.01, 0.41, 0.01, i * 0.054, 0.635, zMid, { rx: 0.12 });
  }
  addGroundAO(b, m, 0.33, 0.33);
}

/* ------------------------------------------------------------------ */
/* BANQUETTE BOIS À LAMES AVEC COUSSINS ROUGES (photo 8)               */
/* Dossier côté -Z local, assise face à +Z local.                      */
/* ------------------------------------------------------------------ */
export function addBanquetteBois(b, m, length = 2.8) {
  // Structure en bois brut massif à lames horizontales épaisses (salon-banquettes-rouges.jpg) :
  // 4 lames épaisses de bois chaud en dossier bas et grands coussins rouges épais qui dépassent au-dessus.
  for (let k = 0; k < 4; k++) {
    b.box(k % 2 === 0 ? m.wood : m.woodLight, length - 0.1, 0.1, 0.04, 0, 0.15 + k * 0.13, -0.31);
  }
  b.box(m.wood, length - 0.06, 0.08, 0.58, 0, 0.35, 0.0);
  b.box(m.wood, length, 0.07, 0.08, 0, 0.63, -0.32); // lisse haute basse derrière les coussins

  for (const px of [-length / 2 + 0.075, length / 2 - 0.075]) {
    for (const pz of [-0.27, 0.27]) {
      b.box(m.wood, 0.12, 0.36, 0.12, px, 0.18, pz);
    }
    b.box(m.wood, 0.13, 0.68, 0.13, px, 0.34, -0.3);
    b.box(m.wood, 0.12, 0.28, 0.11, px, 0.5, 0.28);
    const armGeo = getRoundedBox(0.12, 0.055, 0.68, 0.022, 2);
    b.add(armGeo, m.wood, px, 0.65, -0.01);
  }

  // Grand matelas d'assise rouge écarlate
  const seatCush = getRoundedBox(length - 0.08, 0.155, 0.62, 0.055, 4);
  b.add(seatCush, m.redFabric, 0, 0.445, 0.02);

  // Gros coussins de dos rouges bien ronds et hauts (signature photo salon rouge !)
  const cushions = Math.max(1, Math.round(length / 1.08));
  const cw = (length - 0.2) / cushions;
  const backCush = getRoundedBox(cw - 0.035, 0.42, 0.2, 0.08, 4);
  for (let i = 0; i < cushions; i++) {
    const cx = -length / 2 + 0.1 + cw * (i + 0.5);
    b.add(backCush, m.redFabric, cx, 0.75, -0.18, { rx: -0.18, rz: (i % 2 === 0 ? 0.012 : -0.014) });
  }
  addGroundAO(b, m, length * 0.55, 0.48);
}

/* ------------------------------------------------------------------ */
/* TABLE LONGUE EN PLANCHES DE BOIS (photos 8, 11)                     */
/* ------------------------------------------------------------------ */
export function addSlatTable(b, m, { w = 2.6, d = 0.96, h = 0.77 } = {}) {
  const planks = 5;
  const pw = (d - 0.014 * (planks - 1)) / planks;
  const topGeo = cached('tablePlankUnit', () => new THREE.BoxGeometry(1, 1, 1));
  for (let i = 0; i < planks; i++) {
    const pz = -d / 2 + pw / 2 + i * (pw + 0.014);
    // Légère variation de teinte entre planches pour casser l'uniformité
    b.add(topGeo, i % 2 === 0 ? m.woodLight : m.wood, 0, h - 0.028, pz, { sx: w, sy: 0.055, sz: pw });
  }
  b.box(m.wood, w - 0.16, 0.085, 0.06, 0, h - 0.095, -d / 2 + 0.12);
  b.box(m.wood, w - 0.16, 0.085, 0.06, 0, h - 0.095, d / 2 - 0.12);
  for (const px of [-w / 2 + 0.16, w / 2 - 0.16]) {
    for (const pz of [-d / 2 + 0.12, d / 2 - 0.12]) {
      b.box(m.woodDark, 0.088, h - 0.055, 0.088, px, (h - 0.055) / 2, pz);
    }
  }
  b.box(m.woodDark, w - 0.3, 0.075, 0.06, 0, 0.19, 0);
  addGroundAO(b, m, w * 0.48, d * 0.85);
}

/* ------------------------------------------------------------------ */
/* FÛT NOIR PEINT DE TASSES DE CAFÉ + PLATEAU BOIS (photo 10)          */
/* ------------------------------------------------------------------ */
export function addBarrelTable(b, m, { topRadius = 0.64 } = {}) {
  const barrelGeo = cached('barrelLathe', () => {
    const pts = [
      new THREE.Vector2(0.0, 0.02),
      new THREE.Vector2(0.29, 0.02),
      new THREE.Vector2(0.32, 0.06),
      new THREE.Vector2(0.375, 0.28),
      new THREE.Vector2(0.39, 0.5),
      new THREE.Vector2(0.375, 0.72),
      new THREE.Vector2(0.32, 0.96),
      new THREE.Vector2(0.0, 0.96),
    ];
    return new THREE.LatheGeometry(pts, 20);
  });
  b.add(barrelGeo, m.barrelSide, 0, 0, 0);

  const { sideGeo, topGeo } = getSlabParts(topRadius, 0.065, 5);
  b.add(sideGeo, m.bark, 0, 1.01, 0);
  b.add(topGeo, m.slabTop, 0, 1.01, 0);

  b.cylinder(m.glassClear, 0.038, 0.032, 0.12, 0.18, 1.1, 0.12, {}, 10);
  b.cylinder(m.glassClear, 0.038, 0.032, 0.12, -0.2, 1.1, -0.15, {}, 10);
  addGroundAO(b, m, 0.52, 0.52);
}

/** Tabouret / chaise haute en bois clair (photo 10 : chaises en bois clair autour des fûts). */
export function addBarStool(b, m) {
  const seat = getRoundedBox(0.42, 0.045, 0.41, 0.016, 2);
  b.add(seat, m.woodLight, 0, 0.78, 0);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    b.pole(m.wood, sx * 0.18, 0.76, sz * 0.17, sx * 0.21, 0, sz * 0.21, 0.023, 7);
  }
  // Repose-pieds et traverses en bois
  b.box(m.woodDark, 0.39, 0.028, 0.028, 0, 0.26, 0.19);
  b.box(m.woodDark, 0.39, 0.028, 0.028, 0, 0.26, -0.19);
  b.box(m.woodDark, 0.028, 0.028, 0.38, -0.19, 0.26, 0);
  b.box(m.woodDark, 0.028, 0.028, 0.38, 0.19, 0.26, 0);
  // Dossier à deux lattes en bois clair
  b.pole(m.wood, -0.19, 0.78, -0.19, -0.2, 1.15, -0.25, 0.022, 6);
  b.pole(m.wood, 0.19, 0.78, -0.19, 0.2, 1.15, -0.25, 0.022, 6);
  b.box(m.woodLight, 0.43, 0.14, 0.032, 0, 1.05, -0.24, { rx: -0.2 });
  b.box(m.woodLight, 0.43, 0.08, 0.03, 0, 0.91, -0.22, { rx: -0.2 });
}

/* ------------------------------------------------------------------ */
/* SUSPENSION ROTIN TRESSÉ EN CLOCHE (photo 4 : abat-jour coniques chauds) */
/* Ancre plafond en (0,0,0), descente -Y. Retourne position du point lumineux. */
/* ------------------------------------------------------------------ */
export function addPendantLamp(b, m, { drop = 1.5, radius = 0.33 } = {}) {
  b.cylinder(m.metalBlack, 0.006, 0.006, drop, 0, -drop / 2, 0, {}, 5);
  b.cylinder(m.woodDark, 0.07, 0.08, 0.03, 0, -0.015, 0, {}, 10);

  const shadeGeo = cached(`rattanShadeV2:${radius.toFixed(2)}`, () => {
    const r = radius;
    const pts = [
      new THREE.Vector2(0.05 * r / 0.34, 0),
      new THREE.Vector2(0.09 * r / 0.34, -0.04),
      new THREE.Vector2(0.17 * r / 0.34, -0.11),
      new THREE.Vector2(0.28 * r / 0.34, -0.23),
      new THREE.Vector2(r, -0.4 * (r / 0.34)),
      new THREE.Vector2(r * 1.04, -0.43 * (r / 0.34)),
      new THREE.Vector2(r * 1.0, -0.445 * (r / 0.34)),
    ];
    const g = new THREE.LatheGeometry(pts, 20);
    // Légère nervuration rotin autour de l'abat-jour
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const a = Math.atan2(z, x);
      const f = 1 + 0.018 * Math.cos(a * 20);
      pos.setXYZ(i, x * f, pos.getY(i), z * f);
    }
    g.computeVertexNormals();
    return g;
  });
  const sc = radius / 0.34;
  b.add(shadeGeo, m.rattan, 0, -drop, 0);

  // Collerette tressée du bas
  const rimTorus = cached(`rimTor:${sc.toFixed(2)}`, () => new THREE.TorusGeometry(radius * 1.02, 0.016, 4, 20));
  b.add(rimTorus, m.bambooBrown, 0, -drop - 0.425 * sc, 0, { rx: Math.PI / 2 });

  // Ampoule chaude visible sous l'abat-jour
  const bulbGeo = cached('bulbSphere', () => new THREE.SphereGeometry(0.072, 8, 6));
  b.add(bulbGeo, m.bulbGlow, 0, -drop - 0.34 * sc, 0);
  return { dx: 0, dy: -drop - 0.34 * sc, dz: 0 };
}

/* ------------------------------------------------------------------ */
/* LANTERNE ROUGE PLISSÉE EN SOIE (terrasse & accueil)                 */
/* Position locale (0,0,0) = centre de la lanterne.                   */
/* ------------------------------------------------------------------ */
export function addRedLantern(b, m, { cord = 0.5 } = {}) {
  const lg = cached('lanternPleated', () => {
    const pts = [];
    const N = 10;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const y = (t - 0.5) * 0.5; // -0.25..+0.25
      const r = 0.085 + Math.pow(Math.sin(Math.PI * t), 0.78) * 0.195;
      pts.push(new THREE.Vector2(r, y));
    }
    const g = new THREE.LatheGeometry(pts, 22);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const a = Math.atan2(z, x);
      const pleat = 1 + 0.026 * Math.cos(a * 22);
      pos.setXYZ(i, x * pleat, pos.getY(i), z * pleat);
    }
    g.computeVertexNormals();
    return g;
  });
  b.add(lg, m.lanternRib, 0, 0, 0);

  // Collerettes laquées noires/châtaigne et détails dorés
  b.cylinder(m.woodDark, 0.095, 0.105, 0.055, 0, 0.245, 0, {}, 12);
  b.cylinder(m.woodDark, 0.105, 0.095, 0.055, 0, -0.245, 0, {}, 12);
  b.cylinder(m.rope, 0.112, 0.112, 0.022, 0, 0.222, 0, {}, 12);
  b.cylinder(m.rope, 0.112, 0.112, 0.022, 0, -0.222, 0, {}, 12);

  // Suspension + pompon bordeaux tressé
  b.cylinder(m.metalBlack, 0.005, 0.005, cord, 0, 0.275 + cord / 2, 0, {}, 5);
  b.cylinder(m.burgundyPaint, 0.018, 0.018, 0.06, 0, -0.3, 0, {}, 8);
  const tasselGeo = cached('lanternTassel', () => new THREE.ConeGeometry(0.034, 0.2, 8, 1, true));
  b.add(tasselGeo, m.burgundyPaint, 0, -0.41, 0, { rx: Math.PI }); // pointe en haut vers l'embout, franges évasées en bas
}

/* ------------------------------------------------------------------ */
/* ASSIETTE DE POISSON BRAISÉ GARNI (photos 1 & 6/7)                   */
/* ------------------------------------------------------------------ */
function getFishPlateTailGeo() {
  return cached('fishTailFanV3', () => {
    // Nageoire caudale évasée dans le plan XZ : base en x=0 (rattachée au corps), éventail vers x > 0
    const pts2 = [
      [0, -0.02], [0.082, -0.058], [0.066, 0], [0.082, 0.058], [0, 0.02],
    ];
    const tris = [
      [pts2[0], pts2[2], pts2[1]],
      [pts2[0], pts2[4], pts2[2]],
      [pts2[2], pts2[4], pts2[3]],
    ];
    const pos = [];
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), E1 = new THREE.Vector3(), E2 = new THREE.Vector3();
    const pushOriented = (p0, p1, p2, upSign) => {
      A.set(p0[0], 0, p0[1]); B.set(p1[0], 0, p1[1]); C.set(p2[0], 0, p2[1]);
      E1.subVectors(B, A); E2.subVectors(C, A);
      E1.cross(E2);
      const verts = (E1.y * upSign >= 0) ? [A, B, C] : [A, C, B];
      for (const v of verts) pos.push(v.x, upSign * 0.004, v.z);
    };
    for (const [a, b, c] of tris) {
      pushOriented(a, b, c, 1);
      pushOriented(a, b, c, -1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  });
}

/**
 * Assiette de poisson braisé garni fidèle aux photos officielles :
 * grande assiette blanche, poisson entier doré-caramélisé allongé, rondelles de citron vert,
 * attiéké jaune moulé en deux petits blocs, salade verte + tomate + aloco, ramequin carré de sauce blanche.
 */
export function addPlateOfFish(b, m) {
  const plateGeo = cached('plateLatheV3', () => {
    const pts = [
      new THREE.Vector2(0.0, 0),
      new THREE.Vector2(0.15, 0),
      new THREE.Vector2(0.225, 0.028),
      new THREE.Vector2(0.238, 0.034),
      new THREE.Vector2(0.2, 0.03),
      new THREE.Vector2(0.145, 0.018),
      new THREE.Vector2(0.0, 0.018),
    ];
    return new THREE.LatheGeometry(pts, 22);
  });
  b.add(plateGeo, m.whitePlate, 0, 0, 0);

  const fishGeo = cached('fishPlateBodyV3', () => new THREE.SphereGeometry(1, 14, 9));

  // Poisson entier posé légèrement en diagonale sur le devant de l'assiette
  b.scope(0.015, 0, 0.035, { ry: -0.18 }, () => {
    b.add(fishGeo, m.fishSkin, 0, 0.05, 0, { sx: 0.15, sy: 0.033, sz: 0.058 });
    b.add(getFishPlateTailGeo(), m.fishSkin, 0.138, 0.048, 0);
    // Deux yeux discrets sur les flancs de la tête (côté -X)
    b.add(fishGeo, m.charcoal, -0.122, 0.056, 0.036, { sx: 0.007, sy: 0.007, sz: 0.007 });
    // Rondelles de citron vert sur le dos du poisson (signature photo !)
    for (const [lx, lz] of [[-0.03, 0.004], [0.03, -0.003]]) {
      b.cylinder(m.limeRind, 0.036, 0.036, 0.01, lx, 0.087, lz, { rx: 0.1 }, 10);
      b.cylinder(m.limeFlesh, 0.029, 0.029, 0.012, lx, 0.088, lz, { rx: 0.1 }, 10);
    }
  });

  // Attiéké jaune clair moulé en petits blocs carrés (arrière gauche)
  const riceMold = cached('riceMoldBlock', () => new THREE.CylinderGeometry(0.034, 0.046, 0.044, 4, 1));
  b.add(riceMold, m.riceAttieke, -0.105, 0.04, -0.06, { ry: Math.PI / 4 + 0.15 });
  b.add(riceMold, m.riceAttieke, -0.05, 0.04, -0.105, { ry: Math.PI / 4 - 0.2, sx: 0.85, sy: 0.88, sz: 0.85 });

  // Salade verte + tomate (arrière droit) + dés d'aloco dorés (plats-grillades-delmar.jpg)
  const leafGeo = cached('saladLeafV2', () => new THREE.SphereGeometry(1, 8, 5));
  b.add(leafGeo, m.lettuce, 0.115, 0.036, -0.045, { sx: 0.042, sy: 0.016, sz: 0.032, ry: 0.3, rx: -0.2 });
  b.add(leafGeo, m.lettuce, 0.085, 0.04, -0.09, { sx: 0.038, sy: 0.017, sz: 0.028, ry: -0.5, rx: 0.2 });
  b.add(leafGeo, m.lettuce, 0.142, 0.034, -0.002, { sx: 0.032, sy: 0.013, sz: 0.028, ry: 1.1 });
  b.add(leafGeo, m.tomato, 0.116, 0.053, -0.058, { sx: 0.022, sy: 0.015, sz: 0.022 });
  b.box(m.aloco, 0.022, 0.022, 0.02, 0.045, 0.03, -0.07, { ry: 0.4 });
  b.box(m.aloco, 0.022, 0.022, 0.02, 0.068, 0.03, -0.042, { ry: -0.3 });
  b.box(m.aloco, 0.021, 0.022, 0.021, 0.032, 0.03, -0.108, { ry: 0.8 });

  // Petite rondelle de citron vert posée sur le rebord + ramequin carré de sauce blanche
  b.cylinder(m.limeRind, 0.032, 0.032, 0.008, 0.145, 0.036, 0.085, {}, 10);
  b.cylinder(m.limeFlesh, 0.025, 0.025, 0.01, 0.145, 0.037, 0.085, {}, 10);
  b.box(m.whitePlate, 0.062, 0.036, 0.062, -0.14, 0.036, 0.09, { ry: 0.2 });
  b.box(m.foam, 0.048, 0.007, 0.048, -0.14, 0.055, 0.09, { ry: 0.2 });
  b.box(m.mint, 0.011, 0.003, 0.007, -0.145, 0.059, 0.09, { ry: 0.6 });
  b.box(m.mint, 0.009, 0.003, 0.009, -0.133, 0.059, 0.1, { ry: -0.3 });
}

export function addTableDrink(b, m, x, z, green = false, baseY = 0.77) {
  b.cylinder(m.glassClear, 0.036, 0.03, 0.15, x, baseY + 0.075, z, {}, 10);
  b.cylinder(green ? m.liquidGreen : m.liquidRed, 0.03, 0.027, 0.11, x, baseY + 0.06, z, {}, 10);
  b.cylinder(m.strawYellow, 0.004, 0.004, 0.18, x + 0.012, baseY + 0.12, z, { rz: 0.22 }, 5);
}

export function disposeFurnitureCache() {
  for (const g of geoCache.values()) g.dispose();
  geoCache.clear();
}
