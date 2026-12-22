import * as THREE from '../vendor/three.module.min.js';
import {
  addPendantLamp, addRedLantern, addBanquetteBois, addSlatTable, addWireChair, addTerracottaChair, addPlateOfFish, addTableDrink,
} from './furniture.js';
import { getSlopeSurface, getHipRoofGeometry, getGableTriangleGeo, addScaledBox, addThatchRoll } from './geoHelpers.js';
import { addFernRosette } from './nature.js';

/** Boîte en claire-voie de bambou avec UV calibrés (1 tuile de 16 cannes = 1,44 m de large, ~9 cm par canne). */
export function addClaireVoieBox(b, m, w, h, d, x, y, z, opts = {}) {
  return addScaledBox(b, m.bambooSlats, w, h, d, x, y, z, opts, 1.44, 2.0);
}

/**
 * Frange irrégulière de chaume le long d'une arête A -> B (normale DoubleSide via matériau).
 * Utilise m.thatchFringe dont les brins solides sont en haut (v=1) et s'effilochent vers le bas (v=0).
 */
export function addThatchFringeBand(b, m, ax, ay, az, bx, by, bz, drop = 0.55, tileLen = 1.45) {
  const dist = Math.hypot(bx - ax, by - ay, bz - az);
  if (dist < 0.05) return;
  const segs = Math.max(4, Math.ceil(dist / 0.65));
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t;
    const z = az + (bz - az) * t;
    const wob = 0.84 + 0.28 * Math.abs(Math.sin(i * 2.7 + ax * 0.3));
    pos.push(x, y, z, x, y - drop * wob, z);
    const u = (t * dist) / tileLen;
    uv.push(u, 1, u, 0);
    if (i < segs) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  b.add(g, m.thatchFringe, 0, 0, 0);
  g.dispose();
}

function addGlowPool(b, m, x, y, z, radius) {
  const g = new THREE.PlaneGeometry(1, 1);
  b.add(g, m.warmPool, x, y, z, { rx: -Math.PI / 2, sx: radius * 2, sy: radius * 2, sz: 1 });
  g.dispose();
}

/** Triangle pignon en bambou clair-voie aux UV non déformées (normale +Z ou -Z). */
function addBambooGable(b, m, xCenter, halfWLeft, halfWRight, yBase, yPeak, z, flip = false, material = null) {
  const isThatch = material === m.thatch;
  const g = getGableTriangleGeo(halfWLeft, halfWRight, yBase, yPeak, isThatch ? 2.8 : 1.44, isThatch ? 2.4 : 2.0, flip);
  b.add(g, material || m.bambooSlats, xCenter, 0, z);
}

export function buildArchitecture(scene, b, m, textures, fx) {
  const arch = new THREE.Group();
  arch.name = 'architecture';
  scene.add(arch);

  const geomGroup = new THREE.Group();
  geomGroup.name = 'restaurant-shell';
  arch.add(geomGroup);

  /* ================================================================= */
  /* SOLS : sable tropical + ardoise grise satinée de la véranda          */
  /* ================================================================= */
  const sandGround = new THREE.Mesh(new THREE.PlaneGeometry(135, 145), m.sand);
  sandGround.rotation.x = -Math.PI / 2;
  sandGround.position.set(0, -0.012, -15);
  sandGround.receiveShadow = true;
  arch.add(sandGround);

  // Dallage ardoise (~50 cm) légèrement satiné qui capte les reflets chauds des suspensions (photo 4)
  const hallFloor = new THREE.Mesh(new THREE.PlaneGeometry(16.8, 48.8), m.slateFloor);
  hallFloor.rotation.x = -Math.PI / 2;
  hallFloor.position.set(0.3, 0, -8.75);
  hallFloor.receiveShadow = true;
  arch.add(hallFloor);
  // Sous-dalle ardoise (petite épaisseur visible en coupe sur le sable, dessous de l'ardoise à y=0)
  b.box(m.mortar, 16.8, 0.04, 48.8, 0.3, -0.025, -8.75);

  // Chemin dallé de l'entrée
  const entrancePath = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 16.5), m.slatePath);
  entrancePath.rotation.x = -Math.PI / 2;
  entrancePath.position.set(0, 0, 23.5);
  entrancePath.receiveShadow = true;
  arch.add(entrancePath);
  b.box(m.mortar, 6.5, 0.04, 16.5, 0, -0.025, 23.5);
  // Bordures en pierre naturelle le long du chemin
  for (const bx of [-3.42, 3.42]) {
    b.box(m.stoneBorder, 0.18, 0.09, 16.6, bx, -0.005, 23.5);
  }

  // Pas japonais / dalles dans la cour sablée (photo 11)
  let stepIdx = 0;
  for (let z = -33.5; z >= -52.5; z -= 2.1, stepIdx++) {
    const x = stepIdx % 2 === 0 ? -0.28 : 0.28;
    b.box(m.pathStone, 1.35, 0.05, 1.05, x, -0.006, z, { ry: (stepIdx % 2 === 0 ? 1 : -1) * 0.03 });
  }

  /* ================================================================= */
  /* GRAND PAVILLON SOUS CHAUME : structure bois + rafters + chaume      */
  /* z de +15.5 (façade triangulaire) à -33, x de -8.7 à +9.3            */
  /* ================================================================= */
  const hallXCenter = 0.3;
  const xLeftEave = -8.85;
  const xRightEave = 9.45;
  const yEave = 4.65;
  const yRidge = 8.6;
  const hallZFront = 15.5;
  const hallZBack = -33.0;
  const zMidHall = (hallZFront + hallZBack) / 2;
  const hallLen = hallZFront - hallZBack;

  // Sous-toiture / intrados en nattes de chaume (orientée vers le bas de la salle)
  const soffitL = getSlopeSurface({
    xTop: hallXCenter, yTop: yRidge - 0.36, xBot: xLeftEave - 0.1, yBot: yEave - 0.18,
    zMin: hallZBack - 0.2, zMax: hallZFront + 0.2, uvScaleU: 2.6, uvScaleV: 2.2, facingUp: false, segsSlope: 8, segsZ: 12, waveAmp: 0.01,
  });
  const soffitR = getSlopeSurface({
    xTop: hallXCenter, yTop: yRidge - 0.36, xBot: xRightEave + 0.1, yBot: yEave - 0.18,
    zMin: hallZBack - 0.2, zMax: hallZFront + 0.2, uvScaleU: 2.6, uvScaleV: 2.2, facingUp: false, segsSlope: 8, segsZ: 12, waveAmp: 0.01,
  });
  b.add(soffitL, m.thatchUnder, 0, 0, 0);
  b.add(soffitR, m.thatchUnder, 0, 0, 0);

  // Faîtage : poutre faîtière bois + sac de chaume arrondi
  b.box(m.woodDark, 0.34, 0.38, hallLen + 0.6, hallXCenter, yRidge - 0.62, zMidHall);
  addThatchRoll(b, m.thatchDark, hallXCenter, yRidge + 0.06, zMidHall, hallLen + 0.8, 0.5, 'z');
  // Double bambou de protection sur le faîtage
  b.cylinder(m.bambooBrown, 0.06, 0.06, hallLen + 0.9, hallXCenter - 0.34, yRidge + 0.36, zMidHall, { rx: Math.PI / 2 }, 8);
  b.cylinder(m.bambooBrown, 0.06, 0.06, hallLen + 0.9, hallXCenter + 0.34, yRidge + 0.36, zMidHall, { rx: Math.PI / 2 }, 8);

  // Chevrons / rafters en bois sombre rapprochés (tous les ~0.92 m — signature du plafond photo 4 !)
  const rafterZs = [];
  for (let z = hallZFront - 0.35; z >= hallZBack + 0.25; z -= 0.92) rafterZs.push(z);
  for (const z of rafterZs) {
    b.pole(m.bambooBrown, xLeftEave - 0.05, yEave - 0.34, z, hallXCenter, yRidge - 0.45, z, 0.062, 7, 0.05);
    b.pole(m.bambooBrown, hallXCenter, yRidge - 0.45, z, xRightEave + 0.05, yEave - 0.34, z, 0.05, 7, 0.062);
  }

  // Pannes / lattis de bambou clair parallèles à l'égout (visibles sous le chaume entre les chevrons, photo 4)
  for (let k = 1; k <= 13; k++) {
    const t = k / 14; // 0 = faîtage, 1 = égout
    const xl = hallXCenter + (xLeftEave - hallXCenter) * t;
    const yl = (yRidge - 0.32) + ((yEave - 0.2) - (yRidge - 0.32)) * t;
    const xr = hallXCenter + (xRightEave - hallXCenter) * t;
    b.cylinder(m.bamboo, 0.036, 0.036, hallLen, xl, yl, zMidHall, { rx: Math.PI / 2 }, 6);
    b.cylinder(m.bamboo, 0.036, 0.036, hallLen, xr, yl, zMidHall, { rx: Math.PI / 2 }, 6);
  }

  // Surface extérieure de chaume bien épaisse (normales pointant vers le ciel, UV faîtage -> égout)
  const thatchL = getSlopeSurface({
    xTop: hallXCenter, yTop: yRidge + 0.08, xBot: xLeftEave - 0.35, yBot: yEave - 0.02,
    zMin: hallZBack - 0.35, zMax: hallZFront + 0.38, uvScaleU: 2.9, uvScaleV: 2.7,
    facingUp: true, segsSlope: 28, segsZ: 64, waveAmp: 0.035,
  });
  const thatchR = getSlopeSurface({
    xTop: hallXCenter, yTop: yRidge + 0.08, xBot: xRightEave + 0.35, yBot: yEave - 0.02,
    zMin: hallZBack - 0.35, zMax: hallZFront + 0.38, uvScaleU: 2.9, uvScaleV: 2.7,
    facingUp: true, segsSlope: 28, segsZ: 64, waveAmp: 0.035,
  });
  b.add(thatchL, m.thatch, 0, 0, 0);
  b.add(thatchR, m.thatch, 0, 0, 0);

  // Pôles en bambou posés sur le chaume (contreventement traditionnel visible photos 3 & 5)
  for (const t of [0.22, 0.42, 0.62, 0.82, 0.96]) {
    const xl = hallXCenter + ((xLeftEave - 0.35) - hallXCenter) * t;
    const yl = (yRidge + 0.08) + ((yEave - 0.02) - (yRidge + 0.08)) * t + 0.065;
    const xr = hallXCenter + ((xRightEave + 0.35) - hallXCenter) * t;
    b.cylinder(m.bambooBrown, 0.042, 0.042, hallLen + 0.65, xl, yl, zMidHall, { rx: Math.PI / 2 }, 7);
    b.cylinder(m.bambooBrown, 0.042, 0.042, hallLen + 0.65, xr, yl, zMidHall, { rx: Math.PI / 2 }, 7);
  }

  // Lisières épaisses de chaume (tranche de 0.45 m visible sous les brins) + franges de tiges sur les deux égouts !
  for (const [ex, sgn] of [[xLeftEave - 0.32, -1], [xRightEave + 0.32, 1]]) {
    // Bandeau rond de bambou de chantier sous l'égout + franges tombantes
    b.cylinder(m.bambooBrown, 0.09, 0.09, hallLen + 0.6, ex - sgn * 0.08, yEave - 0.42, zMidHall, { rx: Math.PI / 2 }, 10);
    addThatchFringeBand(b, m, ex, yEave + 0.02, hallZFront + 0.4, ex, yEave - 0.03, hallZBack - 0.36, 0.64, 1.5);
    addThatchFringeBand(b, m, ex - sgn * 0.14, yEave - 0.06, hallZBack - 0.36, ex - sgn * 0.14, yEave - 0.02, hallZFront + 0.4, 0.42, 1.4);
    // Bandeau clair-voie sous égout
    addClaireVoieBox(b, m, 0.08, 0.42, hallLen, ex - sgn * 0.2, yEave - 0.36, zMidHall);
  }

  // Pignons triangulaires clair-voie (avant + arrière) avec charpente bambou apparente
  addBambooGable(b, m, hallXCenter, hallXCenter - xLeftEave - 0.4, xRightEave - hallXCenter + 0.4, yEave - 0.12, yRidge - 0.28, hallZFront + 0.06, false, m.thatch);
  addBambooGable(b, m, hallXCenter, hallXCenter - xLeftEave - 0.4, xRightEave - hallXCenter + 0.4, yEave - 0.12, yRidge - 0.28, hallZBack - 0.06, true);

  // Charpente du pignon avant (z = hallZFront + 0.12) : poutre sablière et chevrons de rives épais en bambou
  const gzFront = hallZFront + 0.12;
  b.pole(m.bambooBrown, xLeftEave - 0.1, yEave - 0.08, gzFront, xRightEave + 0.1, yEave - 0.08, gzFront, 0.14, 10);
  b.pole(m.bambooBrown, xLeftEave - 0.3, yEave - 0.05, gzFront + 0.05, hallXCenter, yRidge - 0.05, gzFront + 0.05, 0.12, 10);
  b.pole(m.bambooBrown, hallXCenter, yRidge - 0.05, gzFront + 0.05, xRightEave + 0.3, yEave - 0.05, gzFront + 0.05, 0.12, 10);
  // Franges de chaume le long des deux rives du pignon avant (chevauchement en paille)
  addThatchFringeBand(b, m, xLeftEave - 0.35, yEave + 0.04, gzFront + 0.12, hallXCenter, yRidge + 0.12, gzFront + 0.12, 0.48, 1.35);
  addThatchFringeBand(b, m, hallXCenter, yRidge + 0.12, gzFront + 0.12, xRightEave + 0.35, yEave + 0.04, gzFront + 0.12, 0.48, 1.35);

  // Entraits et king-post du pignon avant (derrière l'enseigne, très réaliste)
  b.pole(m.bambooBrown, hallXCenter, yEave - 0.05, hallZFront + 0.16, hallXCenter, yRidge - 0.3, hallZFront + 0.16, 0.08, 8);
  b.pole(m.bambooBrown, hallXCenter - 3.8, yEave - 0.05, hallZFront + 0.16, hallXCenter, yRidge - 1.5, hallZFront + 0.16, 0.065, 8);
  b.pole(m.bambooBrown, hallXCenter + 3.8, yEave - 0.05, hallZFront + 0.16, hallXCenter, yRidge - 1.5, hallZFront + 0.16, 0.065, 8);

  // Poteaux en bambou (groupes naturels de cannes liées par des ligatures sombres + soubassements pierre)
  const leftPostZ = [14, 9.5, 5, 0.5, -4, -8.5, -12, -22, -26.5, -31];
  const rightPostZ = [14, 9.5, 5, 0.5, -4, -8.5, -13, -17.5, -22, -26.5, -31];

  const buildColumnCluster = (x, z, dirIn) => {
    b.cylinder(m.bamboo, 0.115, 0.13, 4.65, x, 2.32, z, {}, 12);
    b.cylinder(m.bamboo, 0.072, 0.082, 4.25, x + dirIn * 0.17, 2.12, z + 0.1, {}, 10);
    b.cylinder(m.bambooBrown, 0.068, 0.078, 3.9, x - dirIn * 0.14, 1.95, z + 0.12, {}, 10);
    // Socles de pierre carrés biseautés et liens de cordelette
    b.cylinder(m.stoneBorder, 0.22, 0.27, 0.24, x + 0.01, 0.12, z + 0.04, {}, 8);
    for (const ly of [1.05, 3.75]) {
      b.cylinder(m.rope, 0.185, 0.185, 0.11, x + 0.015, ly, z + 0.05, {}, 12);
    }
    // Contrefiche diagonale vers l'entrait
    b.pole(m.bambooBrown, x, 3.45, z, x + dirIn * 2.0, 4.85, z, 0.055, 8);
  };
  leftPostZ.forEach((z) => buildColumnCluster(-7.5, z, 1));
  rightPostZ.forEach((z) => buildColumnCluster(8.1, z, -1));

  for (const x of [-7.5, 8.1]) {
    b.cylinder(m.bambooBrown, 0.095, 0.095, 47, x, 4.48, -9, { rx: Math.PI / 2 }, 10);
  }

  // Entraits horizontaux + suspensions rotin chaudes (bientôt réchauffées par m.warmPool au sol)
  const beamZList = [13, 8.5, 4, -0.5, -5, -9.5, -14, -22.5, -27, -31.5];
  beamZList.forEach((z, idx) => {
    b.cylinder(m.woodDark, 0.105, 0.105, 16.2, 0.3, 4.78, z, { rz: Math.PI / 2 }, 10);
    b.scope(0.3, 4.78, z, {}, () => {
      const off = addPendantLamp(b, m, { drop: 1.28 + (idx % 2) * 0.22, radius: 0.38 });
      fx.lampPoints.push(new THREE.Vector3(0.3 + off.dx, 4.78 + off.dy, z + off.dz));
      addGlowPool(b, m, 0.3, 0.014, z, 1.9);
    });
    for (const lx of [-4.4, 4.6]) {
      b.scope(lx, 4.45, z - 2.2, {}, () => {
        const off = addPendantLamp(b, m, { drop: 1.0, radius: 0.29 });
        fx.lampPoints.push(new THREE.Vector3(lx + off.dx, 4.45 + off.dy, z - 2.2 + off.dz));
      });
      // Lueurs douces sur l'ardoise sous les suspensions latérales (posées sur le sol, jamais en l'air)
      addGlowPool(b, m, lx < 0 ? -5.5 : 4.5, 0.014, z - 2.2, 1.35);
    }
  });

  /* Murs de fresque bambous verts (photo 8 salon-banquettes-rouges) */
  const addMuralSection = (zFirstCenter, count) => {
    const totalLen = count * 5.0;
    const zCenter = zFirstCenter - (count - 1) * 2.5;
    b.box(m.woodDark, 0.22, 0.26, totalLen + 0.3, -7.62, 0.15, zCenter);
    b.box(m.wood, 0.24, 0.13, totalLen + 0.3, -7.62, 2.86, zCenter);
    b.box(m.limeWall, 0.16, 2.62, totalLen, -7.72, 1.4, zCenter);
    addClaireVoieBox(b, m, 0.08, 1.45, totalLen, -7.64, 3.65, zCenter);

    // Un seul pan de fresque continu (pas de coupure/papier peint répété tous les 5 m)
    const pg = new THREE.PlaneGeometry(totalLen, 2.5);
    const uvAttr = pg.attributes.uv;
    for (let u = 0; u < uvAttr.count; u++) uvAttr.setX(u, uvAttr.getX(u) * (totalLen / 5.0));
    b.add(pg, m.mural, -7.61, 1.5, zCenter, { ry: Math.PI / 2 });
    pg.dispose();
    for (let i = 0; i <= count; i++) {
      b.box(m.wood, 0.12, 2.75, 0.1, -7.55, 1.45, zFirstCenter + 2.5 - i * 5.0);
    }
    b.box(m.wood, 0.14, 2.9, 0.12, -7.55, 1.45, zFirstCenter - (count - 1) * 5.0 - 2.5);
  };
  addMuralSection(10.5, 5); // z = 13 à -12 (laisse la baie du grill -12 à -22 ouverte vers l'extérieur !)

  /* Aménagement de la salle : banquettes bois à coussins rouges + tables lames bois + chaises fil de fer rouge */
  for (const zc of [8.6, 3.4, -1.8, -7.0]) {
    b.scope(-6.95, 0, zc, { ry: Math.PI / 2 }, () => addBanquetteBois(b, m, 4.1));
    b.scope(-5.65, 0, zc, { ry: Math.PI / 2 }, () => {
      addSlatTable(b, m, { w: 3.6, d: 0.95, h: 0.77 });
      // Tables de banquettes garnies comme sur les vraies photos de la véranda
      for (const [px, pz, r] of [[-1.05, 0.04, 0.2], [0.9, -0.05, -0.3]]) {
        b.scope(px, 0.77, pz, { ry: r }, () => addPlateOfFish(b, m));
      }
      addTableDrink(b, m, 0.0, -0.2, true, 0.77);
      addTableDrink(b, m, -0.25, 0.2, false, 0.77);
    });
    for (const dz of [-1.1, 0.15, 1.3]) {
      b.scope(-4.95, 0, zc + dz, { ry: -Math.PI / 2 }, () => addWireChair(b, m));
    }
  }

  return { arch, geomGroup };
}

/** Tables rondes en tranche de bois brut + chaises variées (terracotta moulées et fil de fer). */
export function populateRoundTables(b, m, addLiveEdgeTable) {
  const roundTables = [
    { x: -3.1, z: 11.4, r: 0.75, seed: 5, mix: 'wireTrunk', angles: [0.4, 1.5, 2.6] },
    { x: 4.5, z: 11.6, r: 0.88, seed: 2, mix: 'terra' },
    { x: 4.6, z: 6.4, r: 0.88, seed: 3, mix: 'wire' },
    { x: 4.5, z: 1.2, r: 0.88, seed: 4, mix: 'mix' },
    { x: 4.6, z: -15.8, r: 0.88, seed: 6, mix: 'terra' },
    { x: 4.6, z: -20.8, r: 0.88, seed: 7, mix: 'mix' },
  ];
  roundTables.forEach((t, ti) => {
    b.scope(t.x, 0, t.z, { ry: t.mix === 'wireTrunk' ? 0.35 : ti * 0.8 }, () => {
      addLiveEdgeTable(b, m, { radius: t.r, height: 0.77, legs: t.mix === 'wireTrunk' ? 'trunk' : 'wood', seed: t.seed });
    });
    // Assiette & boissons posées sur le plateau (y = 0.77)
    b.scope(t.x, 0, t.z, { ry: ti * 0.7 }, () => {
      b.scope(0.16, 0.77, 0.14, { ry: 0.3 }, () => addPlateOfFish(b, m));
      addTableDrink(b, m, -0.22, -0.16, true, 0.77);
      addTableDrink(b, m, -0.12, 0.26, false, 0.77);
    });
    const angs = t.angles || [0, 1, 2, 3].map((k) => k * (Math.PI / 2) + 0.45 + ti * 0.3);
    angs.forEach((a, k) => {
      const dist = t.r + 0.38;
      const cx = t.x + Math.sin(a) * dist;
      const cz = t.z + Math.cos(a) * dist;
      b.scope(cx, 0, cz, { ry: a + Math.PI }, () => {
        if (t.mix === 'wireTrunk' || t.mix === 'wire') addWireChair(b, m);
        else if (t.mix === 'terra') addTerracottaChair(b, m, k);
        else if (k % 2 === 1) addWireChair(b, m);
        else addTerracottaChair(b, m, k % 2);
      });
    });
  });
}

/** Salon Bambou (z = -22 à -32 côté x = -7.6, photo 8). */
export function buildSalonBambou(b, m, fx) {
  const totalLen = 10.0;
  const zCenter = -27.0;
  b.box(m.woodDark, 0.2, 0.26, totalLen + 0.3, -7.62, 0.15, zCenter);
  b.box(m.wood, 0.24, 0.13, totalLen + 0.3, -7.62, 2.86, zCenter);
  b.box(m.limeWall, 0.16, 2.62, totalLen, -7.72, 1.4, zCenter);
  addClaireVoieBox(b, m, 0.08, 1.45, totalLen, -7.64, 3.65, zCenter);

  {
    const pg = new THREE.PlaneGeometry(totalLen, 2.5);
    const uvAttr = pg.attributes.uv;
    for (let u = 0; u < uvAttr.count; u++) uvAttr.setX(u, uvAttr.getX(u) * (totalLen / 5.0) + 0.37);
    b.add(pg, m.mural, -7.61, 1.5, zCenter, { ry: Math.PI / 2 });
    pg.dispose();
  }
  for (const zc of [-22.0, -27.0, -32.0]) {
    b.box(m.wood, 0.14, 2.9, 0.12, -7.55, 1.45, zc);
  }

  for (const zc of [-24.6, -29.3]) {
    b.scope(-6.95, 0, zc, { ry: Math.PI / 2 }, () => addBanquetteBois(b, m, 4.2));
    b.scope(-5.65, 0, zc, { ry: Math.PI / 2 }, () => addSlatTable(b, m, { w: 3.7, d: 0.96, h: 0.77 }));
    for (const dz of [-1.15, 0.05, 1.25]) {
      b.scope(-4.95, 0, zc + dz, { ry: -Math.PI / 2 }, () => addWireChair(b, m));
    }
  }

  for (const z of [-24.5, -29.5]) {
    b.scope(-5.4, 4.78, z, {}, () => {
      const off = addPendantLamp(b, m, { drop: 1.95, radius: 0.38 });
      fx.lampPoints.push(new THREE.Vector3(-5.4 + off.dx, 4.78 + off.dy, z + off.dz));
    });
    // Fausse suspension lumineuse centrale douce déjà sur salle
  }
}

/* ================================================================= */
/* PAÏLOTE HIP-ROOF À 4 PANS DE LA COUR (photos 5 & 11 : toits à pans  */
/* sur poteaux de bois sombre, chaume épais à lisières hérissées !)     */
/* ================================================================= */
export function addPaillote(b, m, fx, { cx, cz, radius = 3.5, postH = 3.1, peakH = 6.4, seed = 0 }) {
  const hutRy = (seed % 2 === 0 ? 0.08 : -0.1) + seed * 0.05;
  const cRy = Math.cos(hutRy), sRy = Math.sin(hutRy);
  b.scope(cx, 0, cz, { ry: hutRy }, () => {
    const postHalf = radius * 0.86; // demi-côté du carré de poteaux
    const sidesPos = [
      [-postHalf, -postHalf], [postHalf, -postHalf],
      [postHalf, postHalf], [-postHalf, postHalf],
    ];

    // 4 poteaux d'angle en bois massif (photo 11 : poteaux sombres en section carrée avec sabots pierre)
    for (const [px, pz] of sidesPos) {
      b.box(m.woodDark, 0.2, postH + 0.15, 0.2, px, (postH + 0.15) / 2, pz);
      b.box(m.stoneBorder, 0.3, 0.22, 0.3, px, 0.11, pz);
    }
    // Pannes carrées horizontales reliant les poteaux + poteau central intermédiaire sur grands côtés
    for (let i = 0; i < 4; i++) {
      const [x1, z1] = sidesPos[i];
      const [x2, z2] = sidesPos[(i + 1) % 4];
      b.pole(m.wood, x1, postH - 0.04, z1, x2, postH - 0.04, z2, 0.085, 4); // poutre carrée (4 côtés)
      // Contrefiches d'angle sous la sablière
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      b.pole(m.wood, x1, postH - 0.85, z1, mx * 0.92 + x1 * 0.08, postH - 0.05, mz * 0.92 + z1 * 0.08, 0.05, 5);
      // Bancs / chaises autour de la table sous la paillote
    }

    // Toit à 4 pans : chaume épais extérieur + sous-toit de bambou intérieur visible du dessous !
    const roofHalf = radius * 1.34; // large débordement caractéristique des paillotes
    const yEaveRoof = postH - 0.08;
    const hipOut = getHipRoofGeometry(roofHalf, yEaveRoof, peakH, 3.0, 2.5, true);
    const hipIn = getHipRoofGeometry(roofHalf - 0.08, yEaveRoof - 0.22, peakH - 0.3, 2.6, 2.2, false);
    b.add(hipOut, m.thatch, 0, 0, 0);
    b.add(hipIn, m.thatchUnder, 0, 0, 0);

    // Franges épaisses de chaume tout autour des 4 égouts du toit pyramidal
    const rF = roofHalf;
    addThatchFringeBand(b, m, -rF, yEaveRoof + 0.04, rF, rF, yEaveRoof + 0.04, rF, 0.62, 1.35);
    addThatchFringeBand(b, m, rF, yEaveRoof + 0.04, rF, rF, yEaveRoof + 0.04, -rF, 0.62, 1.35);
    addThatchFringeBand(b, m, rF, yEaveRoof + 0.04, -rF, -rF, yEaveRoof + 0.04, -rF, 0.62, 1.35);
    addThatchFringeBand(b, m, -rF, yEaveRoof + 0.04, -rF, -rF, yEaveRoof + 0.04, rF, 0.62, 1.35);

    // Chevronnage intérieur : 4 arêtiers de bois du sommet aux coins + bambous de rafters intermédiaires
    for (const [px, pz] of [[-rF * 0.92, -rF * 0.92], [rF * 0.92, -rF * 0.92], [rF * 0.92, rF * 0.92], [-rF * 0.92, rF * 0.92]]) {
      b.pole(m.woodDark, 0, peakH - 0.32, 0, px, yEaveRoof - 0.24, pz, 0.065, 6);
    }
    // 2 arêtes intermédiaires par pan (4 pans x 2 = 8 chevrons bambou clair)
    for (const [ex, ez] of [[0, rF * 0.95], [rF * 0.95, 0], [0, -rF * 0.95], [-rF * 0.95, 0]]) {
      b.pole(m.bambooBrown, 0, peakH - 0.34, 0, ex, yEaveRoof - 0.23, ez, 0.04, 6);
    }
    // Anneaux carrés de purlins bambou sous le toit (perspective chaleureuse en dessous)
    for (const f of [0.38, 0.68]) {
      const rr = roofHalf * (1 - f);
      const ry = (peakH - 0.3) * f + (yEaveRoof - 0.22) * (1 - f) - 0.05;
      b.pole(m.bamboo, -rr, ry, rr, rr, ry, rr, 0.035, 6);
      b.pole(m.bamboo, rr, ry, rr, rr, ry, -rr, 0.035, 6);
      b.pole(m.bamboo, rr, ry, -rr, -rr, ry, -rr, 0.035, 6);
      b.pole(m.bamboo, -rr, ry, -rr, -rr, ry, rr, 0.035, 6);
    }

    // Chapeau de chaume noué en haut de la pointe + poinçons bambou croisés (tradition paillote !)
    b.cylinder(m.thatchDark, 0.16, 0.56, 0.95, 0, peakH + 0.22, 0, {}, 12);
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI / 3 + 0.3;
      b.pole(m.bambooBrown, -Math.cos(a) * 0.75, peakH - 0.25, -Math.sin(a) * 0.75, Math.cos(a) * 0.75, peakH - 0.25, Math.sin(a) * 0.75, 0.032, 6);
    }

    // Lanternes rouges suspendues sous les poutres d'angle (au centre on garde une lanterne principale !)
    for (const [lx, lz] of [[-postHalf * 0.82, postHalf * 0.82], [postHalf * 0.82, postHalf * 0.82], [0, 0]]) {
      b.scope(lx, postH - 0.62, lz, {}, () => addRedLantern(b, m, { cord: 0.32 }));
      const worldLX = cx + lx * cRy + lz * sRy;
      const worldLZ = cz - lx * sRy + lz * cRy;
      fx.lanternPoints.push(new THREE.Vector3(worldLX, postH - 0.62, worldLZ));
    }
    addGlowPool(b, m, cx, 0.012, cz, radius * 1.35);

    // Longue table bois parallèle à la banquette (longueur selon X local) + chaises côté sud
    b.scope(0, 0, 0, { ry: 0 }, () => {
      addSlatTable(b, m, { w: 2.8, d: 1.05, h: 0.77 });
      addGlowPool(b, m, 0, 0.782, 0, 1.05);
    });
    b.scope(0, 0, -1.18, { ry: 0 }, () => addBanquetteBois(b, m, 2.8));
    for (const cxo of [-0.85, 0.15, 1.05]) {
      b.scope(cxo, 0, 1.28, { ry: Math.PI }, () => addWireChair(b, m));
    }

    // Petite touffe de fougères près d'un pied de paillote
    addFernRosette(b, m, { x: -postHalf + 0.15, y: -0.03, z: postHalf + 0.35, scale: 0.75, fronds: 7, seed: seed * 7 + 3 });
  });
}
