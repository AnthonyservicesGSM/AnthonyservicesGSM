import * as THREE from '../vendor/three.module.min.js';
import { createRandom } from './textures.js';

/** Construit une feuille de palmier courbée en éventail (un seul BufferGeometry non indexé par feuille). */
function getPalmFrondGeo(variant = 0) {
  const key = `palmFrond:${variant}`;
  if (getPalmFrondGeo.cache.has(key)) return getPalmFrondGeo.cache.get(key);

  const positions = [];
  const normals = [];
  const pushTri = (a, b, c) => {
    const u = new THREE.Vector3().subVectors(b, a);
    const v = new THREE.Vector3().subVectors(c, a);
    const n = new THREE.Vector3().crossVectors(u, v).normalize();
    for (const p of [a, b, c]) {
      positions.push(p.x, p.y, p.z);
      normals.push(n.x, n.y, n.z);
    }
  };

  // Courbe principale de la fronde (suit une arche puis retombe sous la gravité)
  const spinePoint = (t) => {
    const x = t * 3.4; // longueur d'une feuille ~3.4 m
    const y = Math.sin(t * Math.PI * 0.85) * 1.15 - t * t * 1.85;
    const z = (variant - 1) * t * t * 0.35;
    return new THREE.Vector3(x, y, z);
  };

  const pairs = 26;
  for (let i = 1; i <= pairs; i++) {
    const t = i / (pairs + 2);
    const base = spinePoint(t);
    const ahead = spinePoint(Math.min(1, t + 0.04));
    const along = new THREE.Vector3().subVectors(ahead, base).normalize();
    const leafLen = Math.sin(t * Math.PI) * 0.95 + 0.22;
    const leafW = 0.075 * Math.sin(t * Math.PI) + 0.03;

    for (const side of [-1, 1]) {
      // Chaque foliole s'écarte latéralement, avance le long de la fronde et retombe en pointe
      const tip = base.clone().add(new THREE.Vector3(
        along.x * leafLen * 0.42,
        -leafLen * 0.58,
        side * leafLen
      ));
      const mid = base.clone().lerp(tip, 0.45);
      mid.y += 0.06;
      const sideVec = new THREE.Vector3(-along.z, 0, along.x).normalize().multiplyScalar(leafW);
      const lA = mid.clone().add(sideVec);
      const lB = mid.clone().sub(sideVec);
      pushTri(base, lA, tip);
      pushTri(base, tip, lB);
    }
  }

  // Tige centrale légère (fine bande)
  const segs = 16;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const p0 = spinePoint(t0);
    const p1 = spinePoint(t1);
    const w = 0.035 * (1 - t0 * 0.8);
    const a = p0.clone().add(new THREE.Vector3(0, 0, -w));
    const b = p0.clone().add(new THREE.Vector3(0, 0, w));
    const c = p1.clone().add(new THREE.Vector3(0, 0, w));
    const d = p1.clone().add(new THREE.Vector3(0, 0, -w));
    pushTri(a, c, b);
    pushTri(a, d, c);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  getPalmFrondGeo.cache.set(key, g);
  return g;
}
getPalmFrondGeo.cache = new Map();

/** Palmier tropical courbe avec couronne de feuilles en éventail (fusionné via Batcher). */
export function addPalmTree(b, m, { x, z, height = 8.5, leanX = 0.6, leanZ = 0.2, scale = 1, seed = 1 }) {
  const rand = createRandom(seed * 917 + 31);
  const segments = 7;
  let prev = new THREE.Vector3(x, 0, z);
  const trunkTop = new THREE.Vector3();

  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const px = x + Math.sin(t * 1.5) * leanX * scale;
    const py = t * height * scale;
    const pz = z + Math.sin(t * 1.2) * leanZ * scale;
    const next = new THREE.Vector3(px, py, pz);
    const r = (0.2 - t * 0.08) * scale;
    b.pole(m.palmTrunk, prev.x, prev.y, prev.z, next.x, next.y, next.z, r, 9);
    // Anneaux caractéristiques du cocotier
    const ringGeo = new THREE.CylinderGeometry(r * 1.08, r * 1.08, 0.05 * scale, 9);
    b.add(ringGeo, m.bark, next.x, next.y, next.z);
    ringGeo.dispose();
    prev = next;
    if (i === segments) trunkTop.copy(next);
  }

  // Noix de coco groupées sous les feuilles
  const nutGeo = new THREE.SphereGeometry(0.15 * scale, 8, 6);
  for (let k = 0; k < 4; k++) {
    const a = k * 1.6;
    b.add(nutGeo, m.bark, trunkTop.x + Math.cos(a) * 0.2 * scale, trunkTop.y - 0.2 * scale, trunkTop.z + Math.sin(a) * 0.2 * scale);
  }
  nutGeo.dispose();

  // Couronne de 12 frondes épanouies dans toutes les directions
  const frondCount = 11;
  const offset = rand() * Math.PI * 2;
  for (let i = 0; i < frondCount; i++) {
    const a = offset + (i / frondCount) * Math.PI * 2 + (rand() - 0.5) * 0.25;
    const tilt = (rand() - 0.5) * 0.25 + (i % 2 === 0 ? 0.12 : -0.1);
    const s = scale * (0.88 + rand() * 0.26);
    const fg = getPalmFrondGeo(i % 3);
    b.add(fg, [m.leafA, m.leafB, m.leafC][i % 3], trunkTop.x, trunkTop.y - 0.05, trunkTop.z, {
      ry: a,
      rz: tilt,
      sx: s,
      sy: s,
      sz: s,
    });
  }
}

/** Jardinière en planches de bois pleine de végétation tropicale dense (photos 1, 11, 12). */
export function addPlanterBox(b, m, { x, z, w = 2.6, d = 0.85, h = 0.55, ry = 0, lush = 12, flowers = false, seed = 1 }) {
  const rand = createRandom(seed * 331 + 7);
  const bushGeo = new THREE.IcosahedronGeometry(0.38, 1);
  b.scope(x, 0, z, { ry }, () => {
    // Bac bois à planches horizontales
    b.box(m.wood, w, h, d, 0, h / 2, 0);
    b.box(m.woodDark, w + 0.06, 0.06, d + 0.06, 0, h - 0.03, 0);
    b.box(m.soil, w - 0.12, 0.04, d - 0.12, 0, h + 0.01, 0);

    // Buissons verts denses en volume organique
    for (let i = 0; i < lush; i++) {
      const px = (rand() - 0.5) * (w - 0.35);
      const pz = (rand() - 0.5) * (d - 0.25);
      const rScale = 0.55 + rand() * 0.75;
      const py = h + 0.18 + rand() * 0.35;
      b.add(bushGeo, [m.leafB, m.leafA, m.leafC][i % 3], px, py, pz, {
        sx: rScale * 1.1,
        sy: rScale * (1 + rand() * 0.5),
        sz: rScale,
        ry: rand() * 6,
      });
      if (flowers && i % 3 === 0) {
        const fGeo = new THREE.IcosahedronGeometry(0.1, 0);
        b.add(fGeo, m.flowerRed, px + 0.12, py + 0.28, pz, { sx: 1, sy: 0.7, sz: 1 });
        fGeo.dispose();
      }
    }
  });
  bushGeo.dispose();
}

/** Touffe de bambous vivants (tiges fines avec nœuds et hautes plumeaux verts). */
export function addBambooClump(b, m, { x, z, height = 7.5, culms = 9, spread = 1.3, seed = 11 }) {
  const rand = createRandom(seed * 191 + 3);
  for (let i = 0; i < culms; i++) {
    const ox = (rand() - 0.5) * spread;
    const oz = (rand() - 0.5) * spread;
    const h = height * (0.65 + rand() * 0.5);
    const leanX = (rand() - 0.5) * 0.9;
    const leanZ = (rand() - 0.5) * 0.9;
    const r = 0.045 + rand() * 0.025;
    b.pole(i % 3 === 0 ? m.bamboo : m.leafB, x + ox, 0, z + oz, x + ox + leanX, h, z + oz + leanZ, r, 7);

    // Petit bouquet de feuilles étroites près du sommet
    for (let k = 0; k < 5; k++) {
      const ly = h * (0.55 + k * 0.09);
      const lx = x + ox + leanX * (ly / h);
      const lz = z + oz + leanZ * (ly / h);
      b.box(m.leafA, 0.75, 0.025, 0.16, lx + (rand() - 0.5) * 0.3, ly, lz + (rand() - 0.5) * 0.3, {
        ry: rand() * Math.PI,
        rz: (rand() - 0.5) * 0.8,
      });
    }
  }
}
