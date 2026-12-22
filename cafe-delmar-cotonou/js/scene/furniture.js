import * as THREE from '../vendor/three.module.min.js';

/** Petit cache de géométries réutilisées (évite de reconstruire les mêmes formes 500 fois). */
const geoCache = new Map();
function cached(key, build) {
  if (!geoCache.has(key)) geoCache.set(key, build());
  return geoCache.get(key);
}

/* ------------------------------------------------------------------ */
/* TABLES EN TRANCHE DE BOIS BRUT (bords organiques — photos 1 & 8)     */
/* ------------------------------------------------------------------ */
function getSlabParts(radius, thickness, seed = 1) {
  const key = `slab:${radius.toFixed(2)}:${thickness}:${seed}`;
  return cached(key, () => {
    const f = (th) => 1 + 0.065 * Math.sin(3 * th + seed * 1.7) + 0.04 * Math.cos(5 * th - seed);
    const segs = 56;
    const half = thickness / 2;

    // Bord d'écorce (cylindre ouvert personnalisé, indexé avec normales lisses)
    const sidePos = [];
    const sideUV = [];
    const sideIdx = [];
    for (let i = 0; i <= segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      const fx = Math.cos(th) * radius * f(th);
      const fz = Math.sin(th) * radius * f(th);
      sidePos.push(fx, half, fz, fx * 0.98, -half, fz * 0.98);
      sideUV.push((i / segs) * 4, 1, (i / segs) * 4, 0);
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

    // Plateau en bois avec cernes (anneaux radiaux)
    const rings = 8;
    const topPos = [0, half + 0.003, 0];
    const topUV = [0.5, 0.5];
    const topIdx = [];
    for (let r = 1; r <= rings; r++) {
      const rr = (r / rings) * radius;
      for (let i = 0; i <= segs; i++) {
        const th = (i / segs) * Math.PI * 2;
        const fx = Math.cos(th) * rr * f(th);
        const fz = Math.sin(th) * rr * f(th);
        const dome = (1 - (rr / radius) * (rr / radius)) * 0.004;
        topPos.push(fx, half + dome, fz);
        topUV.push(0.5 + fx / (2 * radius * 1.12), 0.5 + fz / (2 * radius * 1.12));
      }
    }
    const stride = segs + 1;
    for (let i = 0; i < segs; i++) {
      topIdx.push(0, 1 + i + 1, 1 + i);
    }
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
  const { sideGeo, topGeo } = getSlabParts(radius, 0.075, seed);
  b.add(sideGeo, m.bark, 0, height - 0.0375, 0);
  b.add(topGeo, m.slabTop, 0, height - 0.0375, 0);

  if (legs === 'wood') {
    // Quatre beaux bûches/pieds en bois brut inclinés
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      b.cylinder(m.woodDark, 0.055, 0.075, height - 0.06, sx * radius * 0.45, (height - 0.06) / 2, sz * radius * 0.45,
        { rz: -sx * 0.12, rx: sz * 0.12 }, 8);
    }
    b.box(m.woodDark, radius * 1.05, 0.06, 0.07, 0, height - 0.12, 0);
  } else {
    // Piètement métallique noir central croisé (style photo 8)
    b.cylinder(m.metalBlack, 0.07, 0.09, height - 0.08, 0, (height - 0.08) / 2, 0, {}, 12);
    b.box(m.metalBlack, radius * 1.1, 0.04, 0.06, 0, height - 0.09, 0);
    b.box(m.metalBlack, 0.06, 0.04, radius * 1.1, 0, height - 0.09, 0);
  }
}

/* ------------------------------------------------------------------ */
/* CHAISE TERRACOTTA MOULÉE (photo 8)                                  */
/* Le devant de la chaise est orienté vers le +Z local.                */
/* ------------------------------------------------------------------ */
export function addTerracottaChair(b, m, variant = 0) {
  const shellMat = variant % 2 === 0 ? m.terracotta : m.terracottaLight;
  // Assise moulée légèrement creusée
  b.box(shellMat, 0.45, 0.045, 0.44, 0, 0.45, 0.02, { rx: -0.05 });
  // Dossier coque incurvé
  const backGeo = cached('terraBack', () => {
    const g = new THREE.CylinderGeometry(0.25, 0.27, 0.44, 14, 1, true, -0.82, 1.64);
    g.rotateY(Math.PI); // courbe ouverte vers l'avant (+Z)
    return g;
  });
  b.add(backGeo, shellMat, 0, 0.67, -0.17, { rx: -0.16 });

  // Pieds métalliques noirs évasés
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    b.cylinder(m.metalBlack, 0.013, 0.01, 0.46, sx * 0.185, 0.225, sz * 0.18,
      { rx: -sz * 0.13, rz: sx * 0.13 }, 8);
  }
}

/* ------------------------------------------------------------------ */
/* CHAISE MÉTALLIQUE NOIRE À ASSISE ROUGE (photo 1)                    */
/* ------------------------------------------------------------------ */
export function addWireChair(b, m) {
  // Assise rouge capitonnée
  b.box(m.redFabric, 0.41, 0.055, 0.41, 0, 0.44, 0);
  // Cadre noir sous assise
  b.box(m.metalBlack, 0.43, 0.025, 0.43, 0, 0.405, 0);

  // Pieds filiformes noirs
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    b.cylinder(m.metalBlack, 0.012, 0.01, 0.43, sx * 0.2, 0.21, sz * 0.2,
      { rx: -sz * 0.1, rz: sx * 0.1 }, 6);
  }
  // Dossier treillis noir (arceau + barreaux fins éventail)
  const hoop = cached('wireHoop', () => new THREE.TorusGeometry(0.21, 0.013, 6, 18, Math.PI));
  b.add(hoop, m.metalBlack, 0, 0.66, -0.2, { rx: 0 });
  b.cylinder(m.metalBlack, 0.013, 0.013, 0.44, -0.21, 0.44, -0.2, {}, 6);
  b.cylinder(m.metalBlack, 0.013, 0.013, 0.44, 0.21, 0.44, -0.2, {}, 6);
  for (let i = -3; i <= 3; i++) {
    const x0 = i * 0.05;
    const h = 0.38 - Math.abs(i) * 0.02;
    b.cylinder(m.metalBlack, 0.005, 0.005, h, x0 * 0.85, 0.45 + h / 2, -0.2, { rz: -x0 * 0.6 }, 5);
  }
}

/* ------------------------------------------------------------------ */
/* BANQUETTE BOIS À COUSSINS ROUGES (salon photo 7)                    */
/* Dossier du côté -Z local, assise face à +Z local.                   */
/* ------------------------------------------------------------------ */
export function addBanquetteBois(b, m, length = 2.8) {
  // Base en bois avec pieds massifs et planches
  b.box(m.wood, length, 0.05, 0.7, 0, 0.36, 0);
  for (const px of [-length / 2 + 0.08, length / 2 - 0.08]) {
    for (const pz of [-0.29, 0.29]) {
      b.box(m.woodDark, 0.1, 0.36, 0.1, px, 0.18, pz);
    }
  }
  // Traverse avant en bois
  b.box(m.woodLight, length - 0.12, 0.16, 0.035, 0, 0.2, 0.32);
  b.box(m.wood, length - 0.12, 0.16, 0.035, 0, 0.2, -0.32);

  // Assise rouge épaisse
  b.box(m.redFabric, length - 0.06, 0.15, 0.66, 0, 0.46, 0.02);

  // Dossier bois + coussins rouges capitonnés
  for (const px of [-length / 2 + 0.06, length / 2 - 0.06]) {
    b.box(m.woodDark, 0.09, 1.02, 0.09, px, 0.51, -0.33);
  }
  b.box(m.wood, length, 0.12, 0.08, 0, 1.0, -0.33);
  b.box(m.woodLight, length - 0.1, 0.5, 0.04, 0, 0.72, -0.34);

  const cushions = Math.max(1, Math.round(length / 0.95));
  const cw = (length - 0.18) / cushions;
  for (let i = 0; i < cushions; i++) {
    const cx = -length / 2 + 0.12 + cw * (i + 0.5);
    b.box(m.redFabric, cw - 0.035, 0.44, 0.14, cx, 0.76, -0.24, { rx: -0.13 });
    // Bouton capitonné subtil
    b.cylinder(m.redFabricDark, 0.012, 0.012, 0.02, cx, 0.76, -0.165, { rx: Math.PI / 2 }, 6);
  }
}

/* ------------------------------------------------------------------ */
/* TABLE LONGUE EN PLANCHES DE BOIS (photos 7, 11)                     */
/* ------------------------------------------------------------------ */
export function addSlatTable(b, m, { w = 2.6, d = 0.96, h = 0.77 } = {}) {
  const planks = 5;
  const pw = (d - 0.03 * (planks - 1)) / planks;
  for (let i = 0; i < planks; i++) {
    const pz = -d / 2 + pw / 2 + i * (pw + 0.03);
    b.box(m.woodLight, w, 0.055, pw, 0, h - 0.028, pz);
  }
  b.box(m.wood, w - 0.16, 0.08, 0.06, 0, h - 0.09, -d / 2 + 0.12);
  b.box(m.wood, w - 0.16, 0.08, 0.06, 0, h - 0.09, d / 2 - 0.12);
  for (const px of [-w / 2 + 0.16, w / 2 - 0.16]) {
    for (const pz of [-d / 2 + 0.12, d / 2 - 0.12]) {
      b.box(m.woodDark, 0.085, h - 0.055, 0.085, px, (h - 0.055) / 2, pz);
    }
  }
  b.box(m.woodDark, w - 0.3, 0.07, 0.06, 0, 0.2, 0);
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
      new THREE.Vector2(0.37, 0.28),
      new THREE.Vector2(0.385, 0.5),
      new THREE.Vector2(0.37, 0.72),
      new THREE.Vector2(0.32, 0.96),
      new THREE.Vector2(0.0, 0.96),
    ];
    return new THREE.LatheGeometry(pts, 28);
  });
  b.add(barrelGeo, m.barrelSide, 0, 0, 0);

  // Gros plateau de bois naturel posé sur le fût
  const { sideGeo, topGeo } = getSlabParts(topRadius, 0.06, 5);
  b.add(sideGeo, m.bark, 0, 1.0, 0);
  b.add(topGeo, m.woodLight, 0, 1.0, 0);

  // Deux verres posés dessus (hauteur de surface ~1.03)
  b.cylinder(m.glassClear, 0.038, 0.032, 0.12, 0.18, 1.09, 0.12, {}, 10);
  b.cylinder(m.glassClear, 0.038, 0.032, 0.12, -0.2, 1.09, -0.15, {}, 10);
}

/** Tabouret haut bois clair (style chaises de la photo 10). */
export function addBarStool(b, m) {
  b.box(m.woodLight, 0.44, 0.04, 0.43, 0, 0.78, 0);
  b.box(m.woodLight, 0.44, 0.36, 0.035, 0, 0.98, -0.2, { rx: -0.14 });
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    b.cylinder(m.metalBlack, 0.016, 0.013, 0.78, sx * 0.19, 0.39, sz * 0.18,
      { rx: -sz * 0.07, rz: sx * 0.07 }, 8);
  }
  // Repose-pieds métallique carré
  b.box(m.metalBlack, 0.4, 0.018, 0.018, 0, 0.26, 0.19);
  b.box(m.metalBlack, 0.4, 0.018, 0.018, 0, 0.26, -0.19);
}

/* ------------------------------------------------------------------ */
/* SUSPENSION EN ROTIN TRESSÉ (photo 1)                                */
/* Coordonnées locales : point d'ancrage au plafond en (0,0,0), descente -Y */
/* Retourne la position du point lumineux en coordonnées parentes du scope. */
/* ------------------------------------------------------------------ */
export function addPendantLamp(b, m, { drop = 1.5, radius = 0.33 } = {}) {
  b.cylinder(m.metalBlack, 0.008, 0.008, drop, 0, -drop / 2, 0, {}, 5);
  const shadeGeo = cached('rattanShade', () => {
    const pts = [
      new THREE.Vector2(0.045, 0),
      new THREE.Vector2(0.09, -0.05),
      new THREE.Vector2(0.19, -0.13),
      new THREE.Vector2(0.31, -0.28),
      new THREE.Vector2(0.35, -0.42),
      new THREE.Vector2(0.33, -0.43),
      new THREE.Vector2(0.28, -0.28),
      new THREE.Vector2(0.16, -0.14),
    ];
    return new THREE.LatheGeometry(pts, 24);
  });
  b.add(shadeGeo, m.rattan, 0, -drop, 0, { sx: radius / 0.35, sz: radius / 0.35, sy: radius / 0.35 });

  // Ampoule chaude à l'intérieur
  const bulbGeo = cached('bulbSphere', () => new THREE.SphereGeometry(0.065, 12, 10));
  b.add(bulbGeo, m.bulbGlow, 0, -drop - 0.28 * (radius / 0.35), 0);
  return { dx: 0, dy: -drop - 0.28 * (radius / 0.35), dz: 0 };
}

/* ------------------------------------------------------------------ */
/* LANTERNE ROUGE RONDE (terrasse photos 11 & 12)                      */
/* Position locale (x, y, z) = centre de la lanterne                   */
/* ------------------------------------------------------------------ */
export function addRedLantern(b, m, { cord = 0.5 } = {}) {
  const lg = cached('lanternSphere', () => new THREE.SphereGeometry(0.25, 18, 14));
  b.add(lg, m.lanternRed, 0, 0, 0, { sy: 0.84 });
  b.cylinder(m.woodDark, 0.08, 0.09, 0.05, 0, 0.21, 0, {}, 12);
  b.cylinder(m.woodDark, 0.09, 0.08, 0.05, 0, -0.21, 0, {}, 12);
  b.cylinder(m.metalBlack, 0.006, 0.006, cord, 0, 0.23 + cord / 2, 0, {}, 5);
  b.cylinder(m.burgundyPaint, 0.02, 0.012, 0.16, 0, -0.31, 0, {}, 8);
}

/* ------------------------------------------------------------------ */
/* ASSIETTE DE POISSON BRAISÉ GARNI (photos 9 & unnamed.jpg)           */
/* Servie sur un plateau ou une table                                  */
/* ------------------------------------------------------------------ */
export function addPlateOfFish(b, m) {
  const plateGeo = cached('plateLathe', () => {
    const pts = [
      new THREE.Vector2(0.0, 0),
      new THREE.Vector2(0.14, 0),
      new THREE.Vector2(0.18, 0.012),
      new THREE.Vector2(0.225, 0.03),
      new THREE.Vector2(0.23, 0.036),
      new THREE.Vector2(0.205, 0.036),
      new THREE.Vector2(0.15, 0.019),
      new THREE.Vector2(0.0, 0.018),
    ];
    return new THREE.LatheGeometry(pts, 26);
  });
  b.add(plateGeo, m.whitePlate, 0, 0, 0);

  // Attiéké / riz jaune (monticule moelleux à gauche)
  const moundGeo = cached('riceMound', () => new THREE.SphereGeometry(1, 12, 10));
  b.add(moundGeo, m.riceAttieke, -0.11, 0.026, 0.03, { sx: 0.085, sy: 0.045, sz: 0.1 });

  // Poisson entier braisé au centre (corps oval + queue triangulaire)
  const fishGeo = cached('fishBody', () => new THREE.SphereGeometry(1, 18, 12));
  b.add(fishGeo, m.fishSkin, 0.04, 0.052, 0.0, { sx: 0.072, sy: 0.035, sz: 0.17, ry: -0.18 });
  // Nageoire caudale aplatie
  b.box(m.fishSkin, 0.09, 0.012, 0.085, 0.03, 0.045, -0.2, { ry: -0.35 });
  // Marques de grill au feu de bois
  for (let i = -2; i <= 2; i++) {
    b.box(m.metalGrill, 0.1, 0.004, 0.008, 0.04 - i * 0.01, 0.085, i * 0.045, { ry: -0.18 + 0.45 });
  }

  // Tranches rondes de citron vert posées sur le poisson (signature des photos !)
  for (const [lx, ly, lz, rx] of [[0.05, 0.09, 0.05, 0.18], [0.03, 0.092, -0.06, -0.2]]) {
    b.cylinder(m.limeRind, 0.042, 0.042, 0.016, lx, ly, lz, { rx, ry: 0.4 }, 14);
    b.cylinder(m.limeFlesh, 0.036, 0.036, 0.018, lx, ly + 0.001, lz, { rx, ry: 0.4 }, 14);
  }

  // Salade composée croquante (laitue verte, betterave, tomate)
  b.add(moundGeo, m.lettuce, 0.14, 0.03, 0.11, { sx: 0.055, sy: 0.025, sz: 0.055 });
  b.add(moundGeo, m.lettuce, 0.11, 0.03, 0.15, { sx: 0.05, sy: 0.022, sz: 0.05 });
  b.cylinder(m.tomato, 0.03, 0.03, 0.012, 0.15, 0.052, 0.11, {}, 12);
  b.cylinder(m.beet, 0.032, 0.032, 0.01, 0.13, 0.045, 0.14, {}, 12);

  // Petit ramequin carré blanc à sauce tomate / salade maison
  b.box(m.whitePlate, 0.085, 0.05, 0.085, -0.11, 0.025, -0.15);
  b.box(m.sauceOrange, 0.066, 0.008, 0.066, -0.11, 0.052, -0.15);
}

/** Verre de cocktail simple pour dresser les tables en 3D. */
export function addTableDrink(b, m, x, z, green = false) {
  b.cylinder(m.glassClear, 0.036, 0.03, 0.15, x, 0.86, z, {}, 10);
  b.cylinder(green ? m.liquidGreen : m.liquidRed, 0.03, 0.027, 0.11, x, 0.85, z, {}, 10);
  b.cylinder(m.strawYellow, 0.004, 0.004, 0.18, x + 0.012, 0.92, z, { rz: 0.22 }, 5);
}

export function disposeFurnitureCache() {
  for (const g of geoCache.values()) g.dispose();
  geoCache.clear();
}
