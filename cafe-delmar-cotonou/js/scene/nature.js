import * as THREE from '../vendor/three.module.min.js';
import { createRandom } from './textures.js';
import { getCurvedRibbon } from './geoHelpers.js';

/** Petite géométrie de fleur d'hibiscus à 5 pétales (cache partagé). */
function getHibiscusGeo() {
  if (getHibiscusGeo.g) return getHibiscusGeo.g;
  const geos = [];
  const petal = new THREE.CircleGeometry(0.055, 8);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const p = petal.clone();
    p.scale(0.85, 1.25, 1);
    p.translate(0, 0.042, 0);
    p.rotateX(-0.38);
    p.rotateZ(a);
    geos.push(p);
  }
  petal.dispose();
  // Fusionner manuellement simple (petits groupes non indexés)
  let total = 0;
  const nonIdx = geos.map((g) => {
    const n = g.toNonIndexed();
    total += n.attributes.position.count;
    return n;
  });
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  let o = 0;
  nonIdx.forEach((n) => {
    pos.set(n.attributes.position.array, o * 3);
    nor.set(n.attributes.normal.array, o * 3);
    uv.set(n.attributes.uv.array, o * 2);
    o += n.attributes.position.count;
  });
  geos.forEach((g) => g.dispose());
  nonIdx.forEach((g) => g.dispose());
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  getHibiscusGeo.g = merged;
  return merged;
}

/** Coque réutilisable pour touffes de plantes en croix inclinée (jamais vues à plat). */
function getBushCardGeo() {
  if (!getBushCardGeo.g) {
    const g = new THREE.PlaneGeometry(1, 1);
    g.translate(0, 0.5, 0); // base à y=0 pour le shader de vent (uv.y = hauteur)
    getBushCardGeo.g = g;
  }
  return getBushCardGeo.g;
}

/**
 * Touffe d'arbuste tropical composée de 4 cartes végétales croisées et inclinées :
 * texture avec des dizaines de feuilles découpées (alphaTest) -> feuillage réaliste, pas une boule verte.
 */
export function addBushTuft(b, m, { x, y, z, size = 0.9, ry = 0, mat = null } = {}) {
  const card = getBushCardGeo();
  const mm = mat || m.foliageBush;
  b.scope(x, y, z, { ry }, () => {
    b.add(card, mm, 0, 0, 0, { ry: 0, rz: 0.16, sx: size, sy: size, sz: size });
    b.add(card, mm, 0, 0, 0, { ry: Math.PI * 0.52, rz: -0.14, sx: size, sy: size, sz: size });
    b.add(card, mm, 0, 0.02, 0, { ry: Math.PI * 0.25, rx: -0.52, sx: size * 1.05, sy: size * 0.95, sz: size });
    b.add(card, mm, 0, 0.02, 0, { ry: -Math.PI * 0.28, rx: 0.5, sx: size, sy: size * 0.9, sz: size });
  });
}

/**
 * Rosace de fougères tropicales : frondes courbes en V légèrement creusées,
 * mappées sur une vraie texture de fougère à 32 paires de folioles.
 */
export function addFernRosette(b, m, { x = 0, y = 0, z = 0, scale = 1, fronds = 9, seed = 1 } = {}) {
  const rand = createRandom(seed * 173 + 19);
  // 3 variantes courbes pour éviter l'aspect artificiel en entonnoir parfait
  const variants = [
    getCurvedRibbon({ length: 1.12, width: 0.78, slope: 0.85, tipDrop: 0.2, fold: 0.22, segsL: 5, segsW: 2 }),
    getCurvedRibbon({ length: 1.2, width: 0.84, slope: 0.5, tipDrop: 0.32, fold: 0.2, segsL: 5, segsW: 2 }),
    getCurvedRibbon({ length: 1.02, width: 0.72, slope: 1.15, tipDrop: 0.08, fold: 0.24, segsL: 5, segsW: 2 }),
  ];
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + rand() * 0.4;
    const tier = i % 3;
    const s = scale * (0.82 + rand() * 0.36);
    const tiltY = (rand() - 0.5) * 0.18;
    b.add(variants[tier], m.fernLeaf, x, y + 0.04, z, {
      ry: a,
      rz: tiltY,
      sx: s, sy: s, sz: s,
    });
  }
}

/* ================================================================= */
/* PALMIER COCO TROPICAL (couronne de frondes fines réalistes)          */
/* ================================================================= */
export function addPalmTree(b, m, { x, z, height = 8.5, leanX = 0.6, leanZ = 0.2, scale = 1, seed = 1 }) {
  const rand = createRandom(seed * 917 + 31);
  const segments = 9;
  let prev = new THREE.Vector3(x, -0.08, z);
  let trunkTop = new THREE.Vector3(x, height * scale, z);

  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const px = x + (Math.sin(t * 1.65) * leanX + leanX * 0.4 * t * t) * scale;
    const py = t * height * scale;
    const pz = z + (Math.sin(t * 1.3) * leanZ) * scale;
    const next = new THREE.Vector3(px, py, pz);
    const rBot = (0.24 - (t - 1 / segments) * 0.1) * scale * (i === 1 ? 1.25 : 1);
    const rTop = (0.24 - t * 0.1) * scale;
    b.pole(m.palmTrunk, prev.x, prev.y, prev.z, next.x, next.y, next.z, rBot, 8, rTop);

    // Collerette / cicatrice de feuilles caractéristique du cocotier (alternée pour alléger)
    if (i % 2 === 1 && i < segments) {
      const dir = new THREE.Vector3().subVectors(next, prev).normalize();
      const ringGeo = new THREE.CylinderGeometry(rTop * 1.07, rTop * 1.03, 0.07 * scale, 6);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      ringGeo.applyQuaternion(q);
      b.add(ringGeo, m.palmTrunk, next.x, next.y, next.z);
      ringGeo.dispose();
    }

    prev = next;
    if (i === segments) trunkTop.copy(next);
  }

  // Couronne de 15 frondes réparties en 3 étages d'ouverture (jeunes hautes au centre, retombantes à l'extérieur)
  const frondCount = 15;
  const offset = rand() * Math.PI * 2;
  for (let i = 0; i < frondCount; i++) {
    const a = offset + (i / frondCount) * Math.PI * 2 + (rand() - 0.5) * 0.25;
    const layer = i % 3;
    // layer 0 = jeunes frondes hautes et dressées ; layer 1 = moyennes étalées ; layer 2 = longues frondes basses retombantes
    const slope = layer === 0 ? 1.25 : layer === 1 ? 0.68 : 0.24;
    const tipDrop = layer === 0 ? 0.55 : layer === 1 ? 1.35 : 2.45;
    const len = (layer === 2 ? 3.85 : 3.35) * scale * (0.92 + rand() * 0.16);
    const w = 2.15 * scale * (layer === 0 ? 0.88 : 1);
    const rg = getCurvedRibbon({
      length: len / scale, width: w / scale,
      slope, tipDrop: tipDrop / scale,
      fold: 0.28, twist: (rand() - 0.5) * 0.5,
      curveZ: (rand() - 0.5) * 0.35,
      segsL: 8, segsW: 2,
    });
    const ryTilt = (rand() - 0.5) * 0.16;
    b.add(rg, layer === 2 && i % 4 === 0 ? m.palmLeafDry : m.palmLeaf, trunkTop.x, trunkTop.y - 0.05, trunkTop.z, {
      ry: a,
      rz: ryTilt,
      sx: scale, sy: scale, sz: scale,
    });
  }

  // Gerbe de jeunes feuilles verticales au cœur du palmier
  for (let k = 0; k < 3; k++) {
    const a = offset + k * 2.1;
    const spear = getCurvedRibbon({ length: 2.1, width: 1.0, slope: 1.9, tipDrop: -0.1, fold: 0.45, segsL: 5, segsW: 2 });
    b.add(spear, m.palmLeaf, trunkTop.x, trunkTop.y, trunkTop.z, {
      ry: a, sx: scale, sy: scale, sz: scale,
    });
  }

  // Régime de noix de coco brunes sous les frondes
  const nutGeo = getNutGeo();
  for (let k = 0; k < 6; k++) {
    const a = k * 1.15 + rand() * 0.4;
    b.add(nutGeo, m.bark, trunkTop.x + Math.cos(a) * 0.24 * scale, trunkTop.y - 0.26 * scale, trunkTop.z + Math.sin(a) * 0.24 * scale);
  }

  // Touffe de fougères au pied des grands palmiers (uniquement au ras du sol des grands jardins)
  if (seed % 2 === 1) {
    for (let k = 0; k < 2; k++) {
      const a = seed + k * 2.4;
      addFernRosette(b, m, {
        x: x + Math.cos(a) * 0.85 * scale,
        y: -0.03,
        z: z + Math.sin(a) * 0.85 * scale,
        scale: 0.85 * scale,
        fronds: 7,
        seed: seed * 10 + k,
      });
    }
  }
}
function getNutGeo() {
  if (!getNutGeo.g) getNutGeo.g = new THREE.SphereGeometry(0.14, 8, 5);
  return getNutGeo.g;
}

/* ================================================================= */
/* JARDINIÈRE TROPICALE LUXURIANTE (fougères + feuillages + fleurs)      */
/* ================================================================= */
export function addPlanterBox(b, m, { x, z, w = 2.6, d = 0.85, h = 0.55, ry = 0, lush = 12, flowers = false, seed = 1 }) {
  const rand = createRandom(seed * 331 + 7);
  b.scope(x, 0, z, { ry }, () => {
    // Bac en planches horizontales de bois avec poteaux d'angle et moulures
    const plankH = h / 3;
    for (let p = 0; p < 3; p++) {
      const py = plankH * (p + 0.5);
      b.box(m.wood, w, plankH * 0.92, 0.045, 0, py, d / 2 - 0.02);
      b.box(m.wood, w, plankH * 0.92, 0.045, 0, py, -d / 2 + 0.02);
      b.box(m.wood, 0.045, plankH * 0.92, d - 0.08, w / 2 - 0.02, py, 0);
      b.box(m.wood, 0.045, plankH * 0.92, d - 0.08, -w / 2 + 0.02, py, 0);
    }
    // Cœur sombre + terreau pour ne jamais voir à travers les planches
    b.box(m.soil, w - 0.09, h - 0.04, d - 0.09, 0, (h - 0.04) / 2, 0);
    for (const cx of [-w / 2 + 0.035, w / 2 - 0.035]) {
      for (const cz of [-d / 2 + 0.035, d / 2 - 0.035]) {
        b.box(m.woodDark, 0.085, h + 0.03, 0.085, cx, (h + 0.03) / 2, cz);
      }
    }
    b.box(m.woodDark, w + 0.06, 0.04, d + 0.06, 0, h - 0.01, 0);
    b.box(m.soil, w - 0.1, 0.05, d - 0.1, 0, h + 0.005, 0);

    // Petite ombre au sol autour de la jardinière
    const aoG = getBushCardGeo(); // non utilisé pour AO : plan horizontal dédié
    void aoG;
    const ao = cachedAo();
    b.add(ao, m.aoShadow, 0, 0.045, 0, { rx: -Math.PI / 2, sx: w + 0.7, sy: d + 0.6, sz: 1 });

    // 1) Fond dense de petits arbustes feuillus (cartes croisées texturées feuilles)
    const clusters = Math.max(4, Math.round(lush * 0.5));
    for (let i = 0; i < clusters; i++) {
      const px = ((i + 0.5) / clusters - 0.5) * (w - 0.45) + (rand() - 0.5) * 0.18;
      const pz = (rand() - 0.5) * (d * 0.36);
      const size = 0.62 + rand() * 0.38;
      addBushTuft(b, m, { x: px, y: h + 0.02, z: pz, size, ry: rand() * Math.PI * 2 });
    }
    // Rangée basse de feuillage qui déborde doucement devant les planches (haie continue comme photo 4)
    const lowTufts = Math.max(3, Math.round(w * 2.1));
    for (let i = 0; i < lowTufts; i++) {
      const px = ((i + 0.5) / lowTufts - 0.5) * (w - 0.2);
      const pz = (i % 2 === 0 ? 1 : -1) * (d * 0.36);
      addBushTuft(b, m, { x: px, y: h - 0.14, z: pz, size: 0.44 + rand() * 0.16, ry: rand() * 6 });
    }

    // 2) Rosaces de fougères / petits palmistes disposées en rangée irrégulière devant et au milieu
    const fernCount = Math.max(2, Math.min(7, Math.round(w * 1.45)));
    for (let i = 0; i < fernCount; i++) {
      const px = ((i + 0.5) / fernCount - 0.5) * (w - 0.4) + (rand() - 0.5) * 0.18;
      const pz = (rand() - 0.5) * (d * 0.5) + (i % 2 === 0 ? 0.08 : -0.08);
      const sc = 0.62 + rand() * 0.36;
      addFernRosette(b, m, {
        x: px,
        y: h - 0.02,
        z: pz,
        scale: sc,
        fronds: 8,
        seed: seed * 31 + i,
      });
    }

    // 3) Fleurs d'hibiscus rouges/corail comme sur la photo de la cour
    if (flowers) {
      const fg = getHibiscusGeo();
      for (let f = 0; f < 9; f++) {
        const fx = (rand() - 0.5) * (w - 0.45);
        const fz = (rand() - 0.5) * (d - 0.26);
        const fy = h + 0.3 + rand() * 0.26;
        b.add(fg, f % 3 === 0 ? m.flowerPink : m.flowerRed, fx, fy, fz, {
          rx: -0.55 + rand() * 0.4,
          ry: rand() * Math.PI * 2,
          sx: 0.95, sy: 0.95, sz: 0.95,
        });
      }
    }
  });
}

function cachedAo() {
  if (!cachedAo.g) cachedAo.g = new THREE.PlaneGeometry(1, 1);
  return cachedAo.g;
}

/* ================================================================= */
/* TOUFFE DE BAMBOUS VIVANTS (tiges fines à nœuds + plumeaux de feuilles) */
/* ================================================================= */
export function addBambooClump(b, m, { x, z, height = 7.5, culms = 9, spread = 1.3, seed = 11 }) {
  const rand = createRandom(seed * 191 + 3);
  const cardGeo = getBambooCardGeo();

  for (let i = 0; i < culms; i++) {
    const ox = (rand() - 0.5) * spread;
    const oz = (rand() - 0.5) * spread;
    const h = height * (0.68 + rand() * 0.48);
    const leanX = (rand() - 0.5) * 1.7;
    const leanZ = (rand() - 0.5) * 1.7;
    const r = 0.036 + rand() * 0.026;

    // Tige légèrement courbée en 3 segments effilés (bambou miel ou brun clair selon l'âge)
    const matCulm = i % 4 === 0 ? m.bambooBrown : m.bamboo;
    const pts = [];
    for (let k = 0; k <= 3; k++) {
      const t = k / 3;
      pts.push([
        x + ox + leanX * t * t,
        h * t,
        z + oz + leanZ * t * t,
      ]);
    }
    for (let k = 0; k < 3; k++) {
      const [x1, y1, z1] = pts[k];
      const [x2, y2, z2] = pts[k + 1];
      const rb = r * (1 - k * 0.2);
      const rt = r * (1 - (k + 1) * 0.2);
      b.pole(matCulm, x1, y1, z1, x2, y2, z2, rb, 5, rt);
    }

    // Plumeaux de feuilles délicats sur la moitié haute (grandes cartes feuillues sans tiges invisibles de 8 mm)
    const sprays = 6;
    for (let k = 0; k < sprays; k++) {
      const t = 0.26 + (k / sprays) * 0.78;
      const px = x + ox + leanX * t * t;
      const py = h * t;
      const pz = z + oz + leanZ * t * t;
      const sc = (1.05 + rand() * 0.45) * (0.78 + t * 0.32);
      const ba = k * 2.4 + rand() * 1.4 + i;
      const reach = 0.28 + t * 0.45;
      const ex = px + Math.cos(ba) * reach;
      const ez = pz + Math.sin(ba) * reach;
      const ey = py - 0.05;
      for (let j = 0; j < 3; j++) {
        b.add(cardGeo, m.bambooFoliage, ex, ey, ez, {
          ry: ba + (j - 1) * 1.05 + (rand() - 0.5) * 0.25,
          rz: (j - 1) * 0.38 + (rand() - 0.5) * 0.18,
          rx: -0.12 + (rand() - 0.5) * 0.3,
          sx: sc, sy: sc, sz: sc,
        });
      }
    }
  }

  // Pied de bambous : petite base dense de fougères / touffes basses pour masquer les pieds de tiges nues
  const baseShrubs = 4;
  for (let i = 0; i < baseShrubs; i++) {
    const a = (i / baseShrubs) * Math.PI * 2 + rand() * 0.6;
    addBushTuft(b, m, {
      x: x + Math.cos(a) * spread * 0.42,
      y: -0.02,
      z: z + Math.sin(a) * spread * 0.42,
      size: 0.95 + rand() * 0.45,
      ry: rand() * 6,
    });
  }
}

function getBambooCardGeo() {
  if (!getBambooCardGeo.g) {
    // Origine (0,0,0) au pied des brins (centre-bas de la texture v=0) pour partir exactement du rameau
    const g = new THREE.PlaneGeometry(1.75, 1.55, 1, 1);
    g.translate(0, 0.64, 0);
    getBambooCardGeo.g = g;
  }
  return getBambooCardGeo.g;
}
