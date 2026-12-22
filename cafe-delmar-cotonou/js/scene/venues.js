import * as THREE from '../vendor/three.module.min.js';
import {
  addLiveEdgeTable, addTerracottaChair, addWireChair, addBarrelTable, addBarStool,
  addPendantLamp, addRedLantern, addPlateOfFish, addTableDrink, addSlatTable,
} from './furniture.js';
import { addPaillote, addClaireVoieBox, addThatchFringeBand } from './architecture.js';
import { addPalmTree, addPlanterBox, addBambooClump, addBushTuft, addFernRosette } from './nature.js';
import { createRandom } from './textures.js';
import { getSlopeSurface, addThatchRoll } from './geoHelpers.js';

function canvasTex(w, h, draw, { srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Miroir de boule disco à petites facettes (photo 2). */
function createDiscoMaterial() {
  const map = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2A2F36';
    ctx.fillRect(0, 0, w, h);
    const cell = 8;
    const rand = createRandom(77);
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        const v = Math.floor(160 + rand() * 95);
        ctx.fillStyle = `rgb(${v},${Math.min(255, v + 4)},${Math.min(255, v + 10)})`;
        ctx.fillRect(x + 0.8, y + 0.8, cell - 1.6, cell - 1.6);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(x + 1, y + 1, cell - 2, 1.5);
      }
    }
  });
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({
    map, metalness: 1.0, roughness: 0.1, color: '#FFFFFF', envMapIntensity: 2.2,
  });
}

/* ================================================================= */
/* 1. ENTRÉE : portique bambou sobre (sans 2e toit en doublon !),      */
/*    plantes tropicales réelles, bambous plumeux, palmiers, lampions  */
/* ================================================================= */
export function buildEntranceAndGarden(b, m, fx, textures) {
  const hallSignFinX = 0.3;
  // ENSEIGNE OFFICIELLE DELMAR : disque émaillé bleu ciel posé sur un berceau de poutres de bambou
  // sur le pignon d'entrée (comme enseigne-delmar-logo.jpg et enseigne-sur-paillote.jpg), au-dessus du passage caméra.
  const signGroup = new THREE.Group();
  signGroup.name = 'enseigne-officielle-delmar';
  const signRadius = 1.45;
  signGroup.position.set(0.3, 6.12, 15.9);
  signGroup.rotation.x = -0.05;

  const rimMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.49, 1.49, 0.14, 64), m.bambooBrown);
  rimMesh.rotation.x = Math.PI / 2;
  rimMesh.castShadow = true;
  signGroup.add(rimMesh);

  const backMesh = new THREE.Mesh(new THREE.CircleGeometry(1.45, 64), m.wood);
  backMesh.position.z = -0.072;
  backMesh.rotation.y = Math.PI;
  signGroup.add(backMesh);

  const faceFront = new THREE.Mesh(new THREE.CircleGeometry(signRadius, 72), m.signFace);
  faceFront.position.z = 0.072;
  faceFront.castShadow = false;
  signGroup.add(faceFront);

  signGroup.traverse((o) => { o.userData.isLogoSign = true; });
  fx.sceneRoot.add(signGroup);
  fx.logoSignMesh = signGroup;

  // Berceau de bambou qui porte physiquement le bas de l'enseigne (tangence exacte à y = 4.6718, z = 15.972)
  b.pole(m.bambooBrown, -3.6, 4.5618, 15.9724, 4.2, 4.5618, 15.9724, 0.11, 12);
  b.pole(m.bambooBrown, -3.4, 4.45, 16.06, 4.0, 4.45, 16.06, 0.075, 10);
  for (const bx of [-2.6, 0.3, 3.2]) {
    b.pole(m.bambooBrown, bx, 4.54, 15.5, bx, 4.54, 16.12, 0.055, 8);
    // Liaison verticale vers l'entrait sablière à y ≈ 4.2
    b.pole(m.bamboo, bx, 4.1, 15.62, bx, 4.54, 15.85, 0.045, 6);
  }
  // Poinçons de bambou croisés traditionnels au sommet du pignon (finissent joliment le faîtage)
  b.pole(m.bambooBrown, hallSignFinX - 0.9, 7.6, 15.86, hallSignFinX + 0.68, 9.3, 15.86, 0.055, 6);
  b.pole(m.bambooBrown, hallSignFinX + 0.9, 7.6, 15.86, hallSignFinX - 0.68, 9.3, 15.86, 0.055, 6);
  b.cylinder(m.rope, 0.12, 0.12, 0.14, hallSignFinX, 8.45, 15.86, { rz: 0.62 }, 8);

  // Deux lanternes rouges de façade suspendues à l'entrait bas du pignon, hors passage caméra
  for (const lx of [-5.2, 5.8]) {
    b.scope(lx, 4.05, 15.62, {}, () => addRedLantern(b, m, { cord: 0.4 }));
    fx.lanternPoints.push(new THREE.Vector3(lx, 4.05, 15.62));
  }

  // Pots de fougères dans les intervalles entre banquettes le long du mur vert (photo 0 : touches de vert au sol)
  for (const pz of [6.0, 0.8, -4.45]) {
    b.cylinder(m.pottery, 0.25, 0.19, 0.38, -7.2, 0.19, pz, {}, 12);
    addFernRosette(b, m, { x: -7.2, y: 0.36, z: pz, scale: 0.82, fronds: 9, seed: 700 + Math.round(pz * 10) });
  }

  // Deux poteaux de bienvenue sobres sur le côté du chemin (ils ne bouchent pas le pignon principal)
  for (const gx of [-3.85, 4.15]) {
    b.cylinder(m.bambooBrown, 0.13, 0.15, 4.1, gx, 2.05, 15.75, {}, 12);
    b.cylinder(m.bamboo, 0.075, 0.085, 3.75, gx + (gx < 0 ? -0.2 : 0.2), 1.87, 15.85, {}, 10);
    b.cylinder(m.rope, 0.16, 0.16, 0.1, gx, 1.2, 15.75, {}, 10);
    b.box(m.stoneBorder, 0.5, 0.26, 0.5, gx, 0.13, 15.75);
    // Petite potence latérale portant une lanterne de bienvenue (lanterne hors du passage et sous le pignon)
    const dirIn = gx < 0 ? 1 : -1;
    b.pole(m.bambooBrown, gx, 3.55, 15.75, gx + dirIn * 0.65, 3.55, 15.75, 0.035, 6);
    b.scope(gx + dirIn * 0.55, 3.05, 15.75, {}, () => addRedLantern(b, m, { cord: 0.22 }));
    fx.lanternPoints.push(new THREE.Vector3(gx + dirIn * 0.55, 3.05, 15.75));
  }

  // Tableau ardoise debout à droite de l'entrée (position hors plan de franges d'eau)
  b.scope(5.35, 0, 18.0, { ry: -0.48 }, () => {
    b.box(m.woodDark, 1.18, 0.08, 0.5, 0, 0.04, 0);
    b.box(m.wood, 1.1, 1.55, 0.07, 0, 0.92, -0.06, { rx: -0.1 });
    const board = new THREE.PlaneGeometry(0.96, 1.43);
    b.add(board, m.chalkMenu, 0, 0.92, -0.02, { rx: -0.1 });
    board.dispose();
    b.box(m.wood, 1.06, 1.5, 0.05, 0, 0.88, -0.36, { rx: 0.28 });
    // Cadre bambou du tableau
    b.box(m.bambooBrown, 0.05, 1.58, 0.08, -0.55, 0.92, -0.05, { rx: -0.1 });
    b.box(m.bambooBrown, 0.05, 1.58, 0.08, 0.55, 0.92, -0.05, { rx: -0.1 });
  });

  // Forêt de bambous en arrière-plan (tiges vivantes + plumeaux de feuilles texturés alpha)
  const bambooSpots = [
    [-16, 24, 9], [15.5, 25, 8.5], [-18, 12, 10], [19, 11, 9.5],
    [-19, -4, 10], [22, -4, 10], [-20, -32, 11], [23, -28, 10],
    [-21, -46, 11], [22, -45, 10], [-14, -66, 11], [0, -68, 12], [15, -66, 10],
    // Touffes plus proches derrière les jardinières de l'allée et lisière gauche de la salle
    [-11.6, 27, 6.2], [-12.2, 15, 7.2], [-12.8, -2, 7.6], [-13.0, -12, 7.2],
    [12.4, 18, 7.4], [12.8, -4, 7.8], [-4, -68.5, 11.5],
    [-21.5, -9, 9], [-22.5, -16, 10], [-21.5, -23, 9.5], [-23, -30, 10], [-20, -3, 8.5], [-20.5, -35, 9],
  ];
  for (const [x, z, h] of bambooSpots) {
    addBambooClump(b, m, {
      x, z, height: h,
      culms: h < 8 ? 8 : 10,
      spread: h < 8 ? 1.9 : 2.5,
      seed: Math.round(Math.abs(x * z)) % 997 + 3,
    });
  }

  // Grands cocotiers (frondes fines découpées)
  const palms = [
    { x: -8.5, z: 24, height: 8.5, leanX: -0.8, leanZ: 0.4, seed: 1 },
    { x: 9.4, z: 24.8, height: 9.2, leanX: 0.9, leanZ: -0.3, seed: 2 },
    { x: -12.5, z: 17.5, height: 10.5, leanX: -0.6, leanZ: 0.5, seed: 3 },
    { x: 13.6, z: 18.2, height: 9.8, leanX: 0.7, leanZ: 0.3, seed: 4 },
    { x: -4.8, z: 32.5, height: 8.8, leanX: -0.4, leanZ: 0.6, seed: 5 },
    { x: 5.4, z: 33, height: 9.4, leanX: 0.5, leanZ: 0.4, seed: 6 },
    { x: 2.9, z: -42.5, height: 7.4, leanX: 0.7, leanZ: 0.1, seed: 7 },
    { x: -5.8, z: -50.2, height: 8.2, leanX: -0.5, leanZ: 0.2, seed: 8 },
    { x: -15, z: -36, height: 10.5, leanX: 0.6, leanZ: 0, seed: 9 },
    { x: 15.5, z: -35, height: 10.2, leanX: -0.5, leanZ: 0.3, seed: 10 },
    { x: -15.5, z: -49, height: 11, leanX: 0.8, leanZ: 0, seed: 11 },
    { x: 16, z: -52, height: 10.8, leanX: -0.7, leanZ: 0, seed: 12 },
    { x: -10, z: -63, height: 11.5, leanX: 0.5, leanZ: 0.3, seed: 13 },
    { x: 9.5, z: -64, height: 10.9, leanX: -0.5, leanZ: 0.2, seed: 14 },
    { x: -10.8, z: 7.5, height: 8.4, leanX: -0.4, leanZ: 0.2, seed: 15 },
    { x: -11.5, z: 2, height: 8.9, leanX: 0.3, leanZ: -0.2, seed: 16 },
    { x: 13.2, z: 8, height: 9.2, leanX: 0.5, leanZ: 0, seed: 17 },
    { x: 13.5, z: -24, height: 9.6, leanX: -0.4, leanZ: 0.3, seed: 18 },
  ];
  palms.forEach((p) => addPalmTree(b, m, p));

  // Jardinières en planches de bois garnies de fougères, feuillages & hibiscus (jamais de boules vertes)
  const planters = [
    { x: -4.7, z: 24.2, w: 3.0, d: 0.9, ry: Math.PI / 2 },
    { x: -4.7, z: 19.6, w: 2.8, d: 0.9, ry: Math.PI / 2, flowers: true },
    { x: 5.35, z: 25.2, w: 2.8, d: 0.9, ry: Math.PI / 2 },
    { x: 5.6, z: 21.6, w: 2.5, d: 0.9, ry: Math.PI / 2, flowers: true },
    // Le long de l'extérieur gauche (visible au travers de la baie ouverte, photo 4 : verdure sur les côtés)
    { x: -10.6, z: 11.5, w: 3.6, d: 1.05, ry: 0, flowers: true },
    { x: -10.6, z: 4.0, w: 3.8, d: 1.05, ry: 0 },
    { x: -10.6, z: -3.5, w: 3.6, d: 1.05, ry: 0, flowers: true },
    // Verdure tropicale luxuriante visible par-delà la colonnade ouverte de droite (photo 4 : jardin tout autour)
    { x: 11.3, z: 11.8, w: 3.4, d: 1.1, ry: 0 },
    { x: 11.3, z: 7.2, w: 3.6, d: 1.1, ry: 0, flowers: true },
    { x: 11.3, z: 2.6, w: 3.4, d: 1.1, ry: 0 },
    // Autour de la cour de paillotes (fleurs rouges & fougères comme photo 11)
    { x: -6.8, z: -38.2, w: 2.6, d: 0.95, ry: 0.3, flowers: true },
    { x: 6.9, z: -41.2, w: 2.8, d: 0.95, ry: -0.2, flowers: true },
    { x: -6.5, z: -50.2, w: 2.6, d: 0.95, ry: 0.2, flowers: true },
    { x: 6.8, z: -52.0, w: 2.8, d: 0.95, ry: -0.3, flowers: true },
    // Verdure à côté de l'abri des grillades (visible depuis l'ouverture vers l'extérieur)
    { x: -18.2, z: -15.8, w: 3.8, d: 1.15, ry: 0.15, flowers: true },
    { x: -18.4, z: -23.8, w: 3.8, d: 1.15, ry: -0.12 },
    // Jardinières supplémentaires qui garnissent les côtés de la cour (photo 11)
    { x: -6.2, z: -45.4, w: 2.8, d: 1.0, ry: 0.25, flowers: true },
    { x: 6.5, z: -44.2, w: 2.8, d: 1.0, ry: -0.25, flowers: true },
  ];
  planters.forEach((p, i) => addPlanterBox(b, m, { ...p, h: 0.52, lush: 14, seed: 50 + i }));

  // Touffes libres de fougères autour de l'entrée et aux abords du pavillon
  const fernSpots = [
    [-3.85, 0.22, 27.2], [4.25, 0.22, 27.4], [-3.85, 0.2, 16.4], [4.2, 0.2, 16.5],
    [-6.4, -0.03, 28.6], [7.4, -0.03, 28.4], [-12.8, -0.03, 21.5], [13.5, -0.03, 22.5],
  ];
  fernSpots.forEach(([fxp, fyp, fzp], i) => addFernRosette(b, m, { x: fxp, y: fyp, z: fzp, scale: 0.95, fronds: 10, seed: 300 + i }));

  // Clôtures en demi-cannes de bambou bien calibrées (UV au mètre !) + rails bois + verdure devant
  for (let z = 28; z >= -64; z -= 2.5) {
    for (const fxX of [-15.2, 15.6]) {
      addClaireVoieBox(b, m, 0.08, 2.0, 2.46, fxX, 1.05, z - 1.2);
      b.cylinder(m.bambooBrown, 0.065, 0.075, 2.45, fxX, 1.22, z, {}, 8);
    }
  }
  for (let x = -15; x <= 15; x += 2.5) {
    if (Math.abs(x) < 5.5) continue;
    addClaireVoieBox(b, m, 2.46, 2.0, 0.08, x, 1.05, 29.5);
    b.cylinder(m.bambooBrown, 0.065, 0.075, 2.45, x + 1.2, 1.22, 29.5, {}, 8);
  }

  // Verdure le long des clôtures pour adoucir le périmètre (sans bloquer la vue de l'entrée)
  for (let z = 26; z >= -62; z -= 4.2) {
    addBushTuft(b, m, { x: -14.2, y: -0.04, z, size: 1.55, ry: z * 0.4 });
    addBushTuft(b, m, { x: 14.6, y: -0.04, z: z - 1.4, size: 1.55, ry: z * 0.7 });
  }

  // Ceinture d'arbres tropicaux en arrière-plan (grands feuillages texturés alpha, loin derrière les clôtures)
  // Elle casse l'horizon plat et donne une vraie lisière verte de Cotonou, à très faible coût géométrique.
  const canopyBelt = [
    [-31, 12, 6.5], [-33, 2, 7.5], [-30, -7, 6.2], [-34, -14, 8.0], [-31, -26, 7.0], [-33, -36, 8.2],
    [-30, -46, 6.8], [-33, -57, 8.0], [-25, -24, 5.4], [-26, -39, 5.8],
    [31, 10, 6.5], [33, -4, 7.4], [32, -22, 7.0], [33, -38, 7.6], [30, -54, 7.2],
    [-22, -77, 7.5], [-9, -80, 8.2], [7, -80, 8.0], [22, -77, 7.4],
  ];
  canopyBelt.forEach(([tx, tz, sz], i) => {
    addBushTuft(b, m, { x: tx, y: -0.25, z: tz, size: sz * 0.56, ry: i * 1.7 });
    // Second et troisième voiles plus compacts : lisière dense de feuilles, pas grosses boules vertes
    addBushTuft(b, m, { x: tx + 2.0, y: sz * 0.24, z: tz - 1.4, size: sz * 0.56, ry: i * 2.3 });
    addBushTuft(b, m, { x: tx - 2.2, y: -0.15, z: tz + 2.4, size: sz * 0.5, ry: i * 2.9 });
  });

  // Lisière tropicale dense en arrière-plan (bambous et touffes feuillues au-delà des clôtures)

  // Guirlandes lumineuses en lanière sur les côtés de l'allée (ne traversent JAMAIS l'enseigne !)
  addStringLights(b, m, fx, new THREE.Vector3(-5.9, 4.2, 28.5), new THREE.Vector3(-5.7, 4.25, 19.5), 0.55);
  addStringLights(b, m, fx, new THREE.Vector3(7.0, 4.2, 28.5), new THREE.Vector3(6.8, 4.25, 19.5), 0.55);
  for (const [px, pz] of [[-5.9, 28.5], [-5.7, 19.5], [7.0, 28.5], [6.8, 19.5]]) {
    b.cylinder(m.bambooBrown, 0.07, 0.085, 4.35, px, 2.17, pz, {}, 8);
  }
}

function addStringLights(b, m, fx, pA, pB, sag = 1.3) {
  const curve = new THREE.QuadraticBezierCurve3(
    pA,
    new THREE.Vector3((pA.x + pB.x) / 2, Math.min(pA.y, pB.y) - sag * 2, (pA.z + pB.z) / 2),
    pB
  );
  const tube = new THREE.TubeGeometry(curve, 22, 0.007, 4, false);
  b.add(tube, m.metalBlack);
  tube.dispose();

  const bulbGeo = getStringBulbGeo();
  const bulbs = Math.max(12, Math.floor(pA.distanceTo(pB) / 0.55));
  for (let i = 1; i < bulbs; i++) {
    const pt = curve.getPoint(i / bulbs);
    b.add(bulbGeo, m.bulbGlow, pt.x, pt.y - 0.055, pt.z);
    fx.bulbPoints.push(new THREE.Vector3(pt.x, pt.y - 0.055, pt.z));
  }
}
function getStringBulbGeo() {
  if (!getStringBulbGeo.g) getStringBulbGeo.g = new THREE.SphereGeometry(0.036, 8, 6);
  return getStringBulbGeo.g;
}

/* ================================================================= */
/* 2. LE BAR EN BAMBOU, NICHES AMBRÉES SUR FOND CRÈME & COCKTAILS      */
/* Comptoir en x ≈ 5.35, z de -4.2 à -13.2 (positions conservées)      */
/* ================================================================= */
export function buildBar(b, m, fx, scene) {
  const barX = 5.35;
  const zMin = -13.2;
  const zMax = -4.2;
  const len = zMax - zMin;
  const zMid = (zMin + zMax) / 2;
  const counterTopY = 1.12;

  // Corps du comptoir habillé de vraies cannes de bambou verticales liées (rondes au toucher visuel)
  b.box(m.woodDark, 1.15, 1.02, len, barX, 0.51, zMid);
  for (let z = zMin + 0.055; z <= zMax - 0.04; z += 0.105) {
    b.cylinder(m.bamboo, 0.052, 0.054, 1.02, barX - 0.62, 0.53, z, {}, 7);
  }
  b.box(m.wood, 0.09, 0.09, len + 0.1, barX - 0.65, 1.02, zMid);
  b.box(m.woodDark, 0.09, 0.12, len + 0.1, barX - 0.65, 0.06, zMid);
  b.pole(m.metalBlack, barX - 0.8, 0.2, zMin, barX - 0.8, 0.2, zMax, 0.024, 8);

  // Grand plateau en bois épais + plateau fin satiné dessus
  b.box(m.wood, 1.46, 0.09, len + 0.4, barX - 0.05, counterTopY - 0.045, zMid);
  const barTopGeo = new THREE.BoxGeometry(1.48, 0.016, len + 0.44);
  {
    const uvB = barTopGeo.attributes.uv, posB = barTopGeo.attributes.position;
    for (let i = 0; i < uvB.count; i++) uvB.setXY(i, posB.getZ(i) / 2.4 + 0.5, posB.getX(i) / 1.4 + 0.5);
    uvB.needsUpdate = true;
  }
  b.add(barTopGeo, m.barCounterTop, barX - 0.05, counterTopY + 0.002, zMid);
  barTopGeo.dispose();

  // Paroi arrière du bar (clair-voie de bambou brun)
  b.box(m.woodDark, 0.24, 3.6, len + 0.8, 7.64, 1.8, zMid);
  addClaireVoieBox(b, m, 0.1, 3.45, len + 0.6, 7.48, 1.75, zMid);

  // Meuble à niches en bois avec fond bois ambré rétroéclairé (bar-bambou-bouteilles.jpg : halo doré, jamais du blanc pur)
  const shelfLevels = [1.26, 1.94, 2.62, 3.28];
  b.box(m.woodDark, 0.08, 2.5, len - 0.35, 7.42, 2.2, zMid);
  const nichePlane = new THREE.PlaneGeometry(len - 0.36, 2.44);
  const nUv = nichePlane.attributes.uv;
  for (let i = 0; i < nUv.count; i++) nUv.setX(i, nUv.getX(i) * ((len - 0.36) / 6.2));
  b.add(nichePlane, m.barNiche, 7.37, 2.2, zMid, { ry: -Math.PI / 2 });
  nichePlane.dispose();
  for (const sy of shelfLevels) {
    b.box(m.wood, 0.5, 0.055, len - 0.3, 7.16, sy, zMid);
  }
  // Liserés LED ambrés discrets sous chaque planche (positionnés vers l'arrière pour réchauffer le fond de niche)
  for (const sy of shelfLevels.slice(1)) {
    b.box(m.barShelfGlow, 0.025, 0.012, len - 0.5, 7.22, sy - 0.034, zMid);
  }
  // Montants verticaux en bois sombre découpant des niches
  for (let z = zMax - 0.2; z >= zMin + 0.18; z -= 1.48) {
    b.box(m.woodDark, 0.5, 2.35, 0.075, 7.16, 2.24, z);
  }
  // Plafond du meuble de bar (couronnement)
  b.box(m.woodDark, 0.56, 0.09, len + 0.1, 7.18, 3.44, zMid);

  // Bouteilles en une seule LatheGeometry lisse (épaule + col + bague) en InstancedMesh avec étiquettes crème !
  const positions = [];
  for (let row = 0; row < 3; row++) {
    const shelfY = shelfLevels[row] + 0.028;
    for (let i = 0; i < 24; i++) {
      // Niches remplies de petits groupes de bouteilles variées comme sur la photo officielle du bar
      if ((i + row * 5) % 11 === 0) continue;
      const z = zMin + 0.58 + i * ((len - 1.16) / 23) + ((i % 3) - 1) * 0.025;
      positions.push([7.07 + (i % 2) * 0.045, shelfY, z, row, i]);
    }
  }
  const bottleColors = ['#22461E', '#6B3810', '#7E1D19', '#B98B2E', '#234B56', '#3C2315', '#5D7A2C'];
  const bottleGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0, 0), new THREE.Vector2(0.041, 0), new THREE.Vector2(0.042, 0.2),
    new THREE.Vector2(0.04, 0.23), new THREE.Vector2(0.018, 0.29), new THREE.Vector2(0.016, 0.36),
    new THREE.Vector2(0.019, 0.368), new THREE.Vector2(0.015, 0.372),
  ], 12);
  const labelGeo = new THREE.CylinderGeometry(0.0432, 0.0432, 0.085, 12, 1, true);
  labelGeo.translate(0, 0.1, 0);
  const bottleMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.16, metalness: 0.15, envMapIntensity: 1.3 });
  const labelMat = new THREE.MeshStandardMaterial({ color: '#EFE3C8', roughness: 0.65, side: THREE.DoubleSide });

  const bottles = new THREE.InstancedMesh(bottleGeo, bottleMat, positions.length);
  const labels = new THREE.InstancedMesh(labelGeo, labelMat, positions.length);
  const dummy = new THREE.Object3D();
  positions.forEach(([x, y, z, row, i], idx) => {
    dummy.position.set(x, y, z);
    const s = 0.86 + ((i * 7 + row * 3) % 7) * 0.058;
    const wS = 1.0 + ((i + row) % 3) * 0.12;
    dummy.scale.set(wS, s, wS);
    dummy.updateMatrix();
    bottles.setMatrixAt(idx, dummy.matrix);
    labels.setMatrixAt(idx, dummy.matrix);
    bottles.setColorAt(idx, new THREE.Color(bottleColors[(i * 3 + row * 2) % bottleColors.length]));
    if (labels.setColorAt) labels.setColorAt(idx, new THREE.Color(['#EFE3C8', '#D8B46A', '#C93B2E', '#E6D9B8'][(i + row) % 4]));
  });
  bottles.instanceMatrix.needsUpdate = true;
  labels.instanceMatrix.needsUpdate = true;
  bottles.castShadow = false;
  labels.castShadow = false;
  bottles.name = 'bar-bouteilles';
  labels.name = 'bar-bouteilles-etiquettes';
  fx.sceneRoot.add(bottles);
  fx.sceneRoot.add(labels);

  // Machine à café espresso chromée (reflets PBR réels grâce à envMap !)
  b.scope(5.68, counterTopY + 0.01, -9.6, { ry: -0.57, scale: 0.86 }, () => {
    b.box(m.metalBlack, 0.56, 0.38, 0.44, 0, 0.2, 0);
    b.box(m.metalBlack, 0.58, 0.07, 0.46, 0, 0.42, 0);
    b.box(m.metalGrill, 0.5, 0.16, 0.02, 0, 0.29, 0.222);
    b.box(m.metalChrome, 0.52, 0.035, 0.12, 0, 0.055, 0.21);
    b.box(m.metalChrome, 0.52, 0.022, 0.02, 0, 0.39, 0.222);
    for (const gx of [-0.15, 0.15]) {
      b.cylinder(m.metalChrome, 0.042, 0.042, 0.055, gx, 0.14, 0.23, {}, 10);
      b.cylinder(m.woodDark, 0.017, 0.017, 0.14, gx, 0.13, 0.3, { rx: Math.PI / 2 }, 8);
    }
    for (const cx of [-0.18, -0.06, 0.06, 0.18]) {
      b.cylinder(m.whitePlate, 0.034, 0.025, 0.06, cx, 0.48, 0, {}, 10);
    }
  });

  // Shaker et caisse de citrons verts posés sur le plateau du bar (y surface = counterTopY + 0.01)
  const barSurf = counterTopY + 0.01;
  b.cylinder(m.metalChrome, 0.055, 0.04, 0.14, 5.52, barSurf + 0.07, -11.15, {}, 12);
  b.cylinder(m.metalChrome, 0.042, 0.055, 0.06, 5.52, barSurf + 0.17, -11.15, {}, 12);
  // Petite caisse bois de citrons verts frais à côté des verres signature (clin d'œil photo bar !)
  const crateX = 5.35, crateZ = -8.85, crateW = 0.36, crateD = 0.3;
  b.box(m.wood, crateW, 0.018, crateD, crateX, barSurf + 0.009, crateZ);
  for (const s of [-1, 1]) {
    b.box(m.woodDark, crateW, 0.05, 0.012, crateX, barSurf + 0.04, crateZ + s * (crateD / 2 - 0.006));
    b.box(m.woodDark, 0.012, 0.05, crateD, crateX + s * (crateW / 2 - 0.006), barSurf + 0.04, crateZ);
  }
  const limeGeo = getSmallSphereGeo();
  let lk = 0;
  for (const lx of [-0.11, -0.035, 0.04, 0.115]) {
    for (const lz of [-0.08, 0.0, 0.08]) {
      if ((lk % 5) === 0) { lk++; continue; }
      b.add(limeGeo, m.limeRind, crateX + lx, barSurf + 0.062, crateZ + lz, { sx: 1.1, sy: 1.0, sz: 1.1 });
      lk++;
    }
  }
  for (const [lx, lz] of [[-0.07, -0.04], [0.02, 0.03], [0.09, -0.03]]) {
    b.add(limeGeo, m.limeRind, crateX + lx, barSurf + 0.11, crateZ + lz, { sx: 1.05, sy: 0.95, sz: 1.05 });
  }

  // Les 3 cocktails emblématiques serrés sur leur planche bois (2 rouges corail encadrant le vert pistache au milieu !)
  b.box(m.woodDark, 0.36, 0.016, 0.88, 4.95, counterTopY + 0.018, -7.6);
  const signatureSpots = [
    { x: 4.95, z: -7.37, liquid: m.liquidRed },
    { x: 4.95, z: -7.6, liquid: m.liquidGreen },
    { x: 4.95, z: -7.83, liquid: m.liquidRed },
  ];
  signatureSpots.forEach((sp, idx) => addSignatureCocktail(b, m, sp.x, counterTopY + 0.026, sp.z, sp.liquid, idx));

  for (const z of [-4.75, -5.75, -10.4, -11.5, -12.6]) {
    b.scope(4.0, 0, z, { ry: Math.PI / 2 }, () => addBarStool(b, m));
  }

  // 4 suspensions en rotin alignées au-dessus du comptoir (hauteur réaliste, lueur chaude posée sur le bois)
  for (const lz of [-5.3, -7.4, -9.5, -11.6]) {
    b.scope(barX, 4.55, lz, {}, () => {
      const off = addPendantLamp(b, m, { drop: 1.5, radius: 0.32 });
      fx.lampPoints.push(new THREE.Vector3(barX + off.dx, 4.55 + off.dy, lz + off.dz));
    });
    // Très douce nappe chaude sur le bois du comptoir (préserve le bois foncé des photos)
    const pool = new THREE.PlaneGeometry(1, 1);
    b.add(pool, m.warmPool, barX - 0.15, counterTopY + 0.006, lz, { rx: -Math.PI / 2, sx: 1.2, sy: 1.2, sz: 1 });
    pool.dispose();
  }

  // Boule disco argentée à facettes + suspensions rattan derrière le bar
  const discoMat = createDiscoMaterial();
  const discoBall = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 14), discoMat);
  discoBall.position.set(5.4, 2.92, -8.2);
  discoBall.castShadow = false;
  fx.sceneRoot.add(discoBall);
  b.cylinder(m.metalBlack, 0.007, 0.007, 1.4, 5.4, 4.6, -8.2, {}, 6);
  fx.discoBall = discoBall;

  // Étincelles de reflets de la boule à facettes sur le plafond le soir (1 seul Points = 1 draw call)
  fx.discoSparkles = createDiscoSparkles();
  fx.sceneRoot.add(fx.discoSparkles);
}

function addWoodSlatChair(b, m) {
  // Fauteuil à lattes en bois clair naturel blond (terrasse-paillotes-soiree.jpg : chaises bois clair sous paillotes)
  for (let s = 0; s < 4; s++) {
    b.box(m.woodLight, 0.46, 0.03, 0.085, 0, 0.43, -0.15 + s * 0.1);
  }
  for (const [lx, lz] of [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]]) {
    b.box(m.wood, 0.048, 0.42, 0.048, lx, 0.21, lz);
  }
  for (const lx of [-0.21, 0.21]) {
    b.box(m.wood, 0.05, 0.48, 0.05, lx, 0.65, -0.2, { rx: -0.08 });
  }
  for (const by of [0.56, 0.68, 0.8]) {
    b.box(m.woodLight, 0.48, 0.09, 0.032, 0, by, -0.215, { rx: -0.08 });
  }
  for (const lx of [-0.24, 0.24]) {
    b.box(m.wood, 0.06, 0.04, 0.44, lx, 0.61, 0.0);
    b.box(m.wood, 0.04, 0.18, 0.04, lx, 0.51, 0.18);
  }
}

function getSmallSphereGeo() {
  if (!getSmallSphereGeo.g) getSmallSphereGeo.g = new THREE.SphereGeometry(0.045, 8, 6);
  return getSmallSphereGeo.g;
}

function createDiscoSparkles() {
  const rand = createRandom(1919);
  const N = 44;
  const pos = new Float32Array(N * 3);
  const base = [];
  for (let i = 0; i < N; i++) {
    const x = 5.85 + (rand() - 0.5) * 6.5;
    const y = 4.35 + rand() * 1.8;
    const z = -7.55 + (rand() - 0.5) * 8.0;
    base.push([x, y, z]);
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeBoundingSphere();
  const mat = new THREE.PointsMaterial({
    color: '#FFE6B0', size: 0.085, transparent: true, opacity: 0.0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const pts = new THREE.Points(g, mat);
  pts.userData.base = base;
  return pts;
}

/**
 * Verre à pied élancé et pied rond bien visible (cocktails-frais-maison.jpg) :
 * longue tige fine, coupe tulipe translucide remplie de cocktail corail ou vert pâle,
 * beau dôme blanc de glace pilée/mousse, longue paille jaune-bambou dressée et bouquet de menthe.
 */
function addSignatureCocktail(b, m, x, baseY, z, liquidMat, variant = 0) {
  b.scope(x, baseY, z, { ry: -0.2 + variant * 0.24, scale: 1.18 }, () => {
    // Pied rond évasé et longue tige fine (cocktails-frais-maison.jpg)
    b.cylinder(m.glassClear, 0.012, 0.048, 0.016, 0, 0.008, 0, {}, 20);
    b.cylinder(m.glassClear, 0.048, 0.048, 0.006, 0, 0.003, 0, {}, 20);
    b.cylinder(m.glassClear, 0.0085, 0.01, 0.142, 0, 0.086, 0, {}, 10);

    // Coupe tulipe dont le rebord réel est en local y = 0.152 + 0.184 = 0.336
    const glassGeo = addSignatureCocktail.geo || (addSignatureCocktail.geo = new THREE.LatheGeometry([
      new THREE.Vector2(0.0, 0), new THREE.Vector2(0.02, 0.002), new THREE.Vector2(0.042, 0.022),
      new THREE.Vector2(0.053, 0.07), new THREE.Vector2(0.055, 0.12), new THREE.Vector2(0.05, 0.175),
      new THREE.Vector2(0.0485, 0.184),
    ], 24));
    b.add(glassGeo, m.glassClear, 0, 0.152, 0);

    // Liquide corail franc / vert pistache clair jusqu'à local y = 0.166 + 0.152 = 0.318
    const liqGeo = addSignatureCocktail.liqGeo || (addSignatureCocktail.liqGeo = new THREE.LatheGeometry([
      new THREE.Vector2(0.0, 0), new THREE.Vector2(0.038, 0.016), new THREE.Vector2(0.049, 0.062),
      new THREE.Vector2(0.051, 0.11), new THREE.Vector2(0.047, 0.152), new THREE.Vector2(0.0, 0.152),
    ], 20));
    b.add(liqGeo, liquidMat, 0, 0.166, 0);

    // Collier de mousse blanche au rebord + dôme crémeux posé AU rebord (ancrage y = 0.334, sommet 0.369 !)
    b.cylinder(m.foam, 0.05, 0.049, 0.022, 0, 0.328, 0, {}, 20);
    const domeGeo = addSignatureCocktail.domeGeo || (addSignatureCocktail.domeGeo = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5));
    b.add(domeGeo, m.foam, 0, 0.334, 0, { sx: 0.05, sy: 0.035, sz: 0.05 });
    for (let k = 0; k < 4; k++) {
      const a = k * 1.6 + variant;
      b.add(domeGeo, m.foam, Math.cos(a) * 0.022, 0.364, Math.sin(a) * 0.022, { sx: 0.013, sy: 0.009, sz: 0.013 });
    }

    // Longue paille jaune dressée de travers (part du liquide jusqu'à local y ≈ 0.60, bien au-dessus du dôme !)
    b.pole(m.strawYellow, 0.012, 0.21, 0.006, -0.052, 0.6, 0.024, 0.0055, 7);

    // Bouquet de menthe fraîche posé à côté de la paille (au-dessus du dôme, pas enterré !)
    const mintLeaf = addSignatureCocktail.mintGeo || (addSignatureCocktail.mintGeo = new THREE.SphereGeometry(1, 8, 6));
    for (const [lx, ly, lz, rz, rx] of [
      [0.026, 0.376, 0.01, -0.38, 0.2], [0.04, 0.386, -0.004, -0.65, 0.1],
      [0.016, 0.38, -0.016, 0.14, -0.3], [0.03, 0.368, 0.026, -0.2, 0.5],
    ]) {
      b.add(mintLeaf, m.mint, lx, ly, lz, { sx: 0.014, sy: 0.03, sz: 0.006, rz, rx });
    }
    // Rondelle de citron vert incrustée sur le rebord (y = 0.336)
    b.cylinder(m.limeRind, 0.032, 0.032, 0.007, -0.048, 0.336, 0.005, { rz: 0.45, rx: 0.2 }, 12);
    b.cylinder(m.limeFlesh, 0.026, 0.026, 0.009, -0.048, 0.336, 0.005, { rz: 0.45, rx: 0.2 }, 12);
  });
}

/* ================================================================= */
/* 3. LES GRILLADES AU FEU DE BOIS (abri chaume à propre structure,    */
/*    maçonnerie brique posée, flammes shader GPU, braises & fumée)     */
/* ================================================================= */
export function buildGrillTerrace(b, m, fx, textures) {
  const gcX = -12.0;
  const gcZ = -17.8;

  // Abri-paillote du grill (vraie charpente bambou + toit de chaume à franges, pas un parallélépipède)
  for (const [px, pz] of [[-15.1, -21.4], [-15.1, -14.2], [-8.9, -21.4], [-8.9, -14.2]]) {
    b.cylinder(m.bambooBrown, 0.11, 0.14, 3.85, px, 1.92, pz, {}, 10);
    b.cylinder(m.stoneBorder, 0.22, 0.26, 0.24, px, 0.12, pz, {}, 8);
  }
  const gRoofL = getSlopeSurface({
    xTop: -12.0, yTop: 5.45, xBot: -15.65, yBot: 3.85,
    zMin: -22.05, zMax: -13.55, uvScaleU: 2.6, uvScaleV: 2.4, facingUp: true, segsSlope: 10, segsZ: 12, waveAmp: 0.03,
  });
  const gRoofR = getSlopeSurface({
    xTop: -12.0, yTop: 5.45, xBot: -8.35, yBot: 3.85,
    zMin: -22.05, zMax: -13.55, uvScaleU: 2.6, uvScaleV: 2.4, facingUp: true, segsSlope: 10, segsZ: 12, waveAmp: 0.03,
  });
  b.add(gRoofL, m.thatch, 0, 0, 0);
  b.add(gRoofR, m.thatch, 0, 0, 0);
  // Intrados tressé sous le toit de l'abri grill (au-dessus des chevrons, visible depuis la véranda)
  const gUnderL = getSlopeSurface({
    xTop: -12.0, yTop: 5.34, xBot: -15.56, yBot: 3.76,
    zMin: -22.0, zMax: -13.6, uvScaleU: 2.4, uvScaleV: 2.2, facingUp: false, segsSlope: 5, segsZ: 10, waveAmp: 0,
  });
  const gUnderR = getSlopeSurface({
    xTop: -12.0, yTop: 5.34, xBot: -8.44, yBot: 3.76,
    zMin: -22.0, zMax: -13.6, uvScaleU: 2.4, uvScaleV: 2.2, facingUp: false, segsSlope: 5, segsZ: 10, waveAmp: 0,
  });
  b.add(gUnderL, m.thatchUnder, 0, 0, 0);
  b.add(gUnderR, m.thatchUnder, 0, 0, 0);
  addThatchRoll(b, m.thatchDark, -12.0, 5.5, -17.8, 8.75, 0.28, 'z');
  addThatchFringeBand(b, m, -15.65, 3.88, -22.05, -15.65, 3.88, -13.55, 0.55, 1.3);
  addThatchFringeBand(b, m, -8.35, 3.88, -13.55, -8.35, 3.88, -22.05, 0.55, 1.3);
  // Chevretons & pannes sous l'abri grill
  for (const pz of [-21.4, -19.5, -17.8, -16, -14.2]) {
    b.pole(m.bambooBrown, -15.4, 3.65, pz, -12.0, 5.2, pz, 0.05, 6);
    b.pole(m.bambooBrown, -12.0, 5.2, pz, -8.6, 3.65, pz, 0.05, 6);
  }
  b.pole(m.bambooBrown, -12.0, 5.05, -22.0, -12.0, 5.05, -13.6, 0.085, 8);

  // Brasero / barbecue en maçonnerie de briques posées à joints de mortier (ouverture du foyer sur le dessus)
  const bbqX = -12.2, bbqZ = -19.4, bbqRy = 0.62;
  b.scope(bbqX, 0, bbqZ, { ry: bbqRy }, () => {
    // Cœur mortier sombre (visible dans les joints entre briques)
    b.box(m.mortar, 2.02, 0.88, 0.92, 0, 0.44, 0);
    // 8 rangées de briques espacées pour que le mortier apparaisse en joint creux
    const brickMat = [m.brick, m.brickB];
    for (let row = 0; row < 8; row++) {
      const y = 0.058 + row * 0.112;
      const shift = (row % 2) * 0.135;
      // Façades longues (avant +Z et arrière -Z)
      for (let k = -3; k <= 3; k++) {
        const bx = k * 0.285 + shift * 0.5;
        if (Math.abs(bx) > 0.98) continue;
        b.box(brickMat[(k + row + 10) % 2], 0.265, 0.096, 0.11, bx, y, 0.505);
        b.box(brickMat[(k + row + 11) % 2], 0.265, 0.096, 0.11, bx, y, -0.505);
      }
      // Pignons latéraux (X = ±1.02)
      for (let k = -1; k <= 1; k++) {
        b.box(brickMat[(k + row + 3) % 2], 0.11, 0.096, 0.27, -1.04, y, k * 0.3);
        b.box(brickMat[(k + row + 4) % 2], 0.11, 0.096, 0.27, 1.04, y, k * 0.3);
      }
    }
    // Couronnement en 4 dalles de pierre brutes laissant le foyer à ciel ouvert au centre
    b.box(m.stoneBorder, 2.32, 0.085, 0.2, 0, 0.93, 0.53);
    b.box(m.stoneBorder, 2.32, 0.085, 0.2, 0, 0.93, -0.53);
    b.box(m.stoneBorder, 0.24, 0.085, 0.88, -1.06, 0.93, 0);
    b.box(m.stoneBorder, 0.24, 0.085, 0.88, 1.06, 0.93, 0);
    // Bac à cendres en briques surélevé à l'arrière (petit rebord coupe-feu style photo grill)
    b.box(m.mortar, 2.15, 0.18, 0.12, 0, 1.05, -0.55);
    // Lit de braises incandescentes
    b.box(m.emberGlow, 1.82, 0.05, 0.84, 0, 0.965, 0);
    // Morceaux de charbon de bois noirs irregulars parsemant le lit de braise
    const coalGeo = cachedCoalGeo();
    const rand = createRandom(4242);
    for (let c = 0; c < 14; c++) {
      b.add(coalGeo, m.charcoal, (rand() - 0.5) * 1.55, 0.995 + rand() * 0.015, (rand() - 0.5) * 0.65, {
        sx: 0.04 + rand() * 0.035, sy: 0.02 + rand() * 0.018, sz: 0.04 + rand() * 0.035, ry: rand() * 3,
      });
    }
    // Grille en fer forgé au-dessus des braises
    for (let gx = -0.8; gx <= 0.8; gx += 0.075) {
      b.cylinder(m.metalGrill, 0.0075, 0.0075, 0.86, gx, 1.055, 0, { rx: Math.PI / 2 }, 5);
    }
    b.box(m.metalGrill, 1.86, 0.025, 0.035, 0, 1.055, -0.42);
    b.box(m.metalGrill, 1.86, 0.025, 0.035, 0, 1.055, 0.42);

    // 4 poissons entiers en train de cuire sur la grille avec traces de cuisson
    const fishG = getFishRawGeo();
    for (let i = 0; i < 4; i++) {
      const fx0 = -0.6 + i * 0.4;
      b.add(fishG, m.fishSkin, fx0, 1.115, 0.03, { sx: 0.086, sy: 0.038, sz: 0.26, ry: 0.06 * (i - 1) });
      b.box(m.fishSkin, 0.12, 0.012, 0.11, fx0, 1.105, -0.27);
      for (let st = -2; st <= 2; st++) {
        b.box(m.charcoal, 0.095, 0.005, 0.01, fx0, 1.16, st * 0.065, { ry: 0.32 });
      }
    }
    // Bûches de bois de chauffage empilées sous/à côté du brasero (ambiance feu de bois)
    b.scope(-1.62, 0, 0.1, { ry: 0.2 }, () => {
      for (let ly = 0; ly < 3; ly++) {
        for (let lx = 0; lx < 3 - ly; lx++) {
          b.cylinder(m.bark, 0.085, 0.09, 0.62, lx * 0.18 + ly * 0.09 - 0.18, 0.09 + ly * 0.15, 0, { rx: Math.PI / 2 }, 8);
        }
      }
    });
  });
  void gcX; void gcZ;

  // PointLight unique de la braise (1 des 2 seules PointLights de toute la scène !)
  const fireLight = new THREE.PointLight('#FF7228', 12, 11, 1.7);
  fireLight.position.set(bbqX + 0.2, 1.65, bbqZ + 0.15);
  fx.sceneRoot.add(fireLight);
  fx.fireLight = fireLight;

  // Système de feu GPU ultra léger : 3 meshes seulement (flammes shader, braises Points, fumée Points) !
  fx.fireSystem = createFireSystem(bbqX, bbqZ, textures, bbqRy);
  fx.sceneRoot.add(fx.fireSystem.group);
  // Compatibilité anciens champs
  fx.flames = [];
  fx.smokeSprites = [];

  // Table dressée de 4 poissons braisés + micro-ondes blanc à l'arrière gauche (poissons-braises-assiettes.jpg)
  b.scope(-10.2, 0, -18.0, { ry: 0.80 }, () => {
    addSlatTable(b, m, { w: 2.95, d: 1.55, h: 0.86 });
    const spots = [[0.02, 0.46], [0.72, 0.46], [0.02, -0.08], [0.72, -0.08]];
    spots.forEach(([px, pz], idx) => {
      b.scope(px, 0.86, pz, { ry: [-0.1, 0.08, 0.06, -0.1][idx], scale: 1.08 }, () => addPlateOfFish(b, m));
    });

    // Micro-ondes blanc posé à gauche sur la table (porte vitrée sombre, poignée, molettes)
    const mx = -0.92, mz = -0.36, my = 0.86;
    b.box(m.whitePlate, 0.6, 0.34, 0.34, mx, my + 0.17, mz);
    b.box(m.creamWall, 0.61, 0.022, 0.35, mx, my + 0.34, mz);
    b.box(m.metalBlack, 0.39, 0.225, 0.012, mx - 0.06, my + 0.175, mz + 0.172);
    b.box(m.metalChrome, 0.27, 0.01, 0.006, mx - 0.07, my + 0.25, mz + 0.178);
    b.box(m.metalChrome, 0.017, 0.17, 0.022, mx + 0.14, my + 0.175, mz + 0.184);
    for (const ky of [my + 0.24, my + 0.13]) {
      b.cylinder(m.creamWall, 0.022, 0.022, 0.022, mx + 0.235, ky, mz + 0.176, { rx: Math.PI / 2 }, 10);
    }

    // Deux bols de sauces maison posés devant le micro-ondes (clairement à gauche des assiettes)
    for (const [bx, bz, smat] of [[-0.98, 0.2, m.sauceOrange], [-0.72, 0.28, m.sauceGreen]]) {
      b.cylinder(m.whitePlate, 0.088, 0.062, 0.082, bx, 0.86 + 0.041, bz, {}, 14);
      b.cylinder(smat, 0.074, 0.074, 0.012, bx, 0.86 + 0.076, bz, {}, 14);
    }
  });

  for (const zc of [-24.6, -29.3]) {
    for (const dz of [-1.1, 0.2, 1.2]) {
      b.scope(-5.65, 0.77, zc + dz, { ry: dz * 0.8 }, () => addPlateOfFish(b, m));
    }
    addTableDrink(b, m, -5.4, zc - 0.5, true, 0.77);
    addTableDrink(b, m, -5.85, zc + 0.8, false, 0.77);
  }
}

function cachedCoalGeo() {
  if (!cachedCoalGeo.g) cachedCoalGeo.g = new THREE.IcosahedronGeometry(1, 0);
  return cachedCoalGeo.g;
}
function getFishRawGeo() {
  if (!getFishRawGeo.g) getFishRawGeo.g = new THREE.SphereGeometry(1, 16, 10);
  return getFishRawGeo.g;
}

/* --- Shaders compacts des flammes et de la fumée (1 draw call chacun) --- */
const FIRE_VERT = `
attribute float aPhase;
attribute float aScale;
uniform float uTime;
uniform float uSize;
varying float vPhase;
varying float vAlpha;
void main() {
  vPhase = aPhase;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float flick = 0.8 + 0.28 * sin(uTime * 11.0 + aPhase * 7.0) + 0.15 * sin(uTime * 23.0 + aPhase * 13.0);
  gl_PointSize = uSize * aScale * flick / max(0.5, -mv.z);
  vAlpha = 0.85;
  gl_Position = projectionMatrix * mv;
}
`;

const FIRE_FRAG = `
uniform float uTime;
uniform float uOpacity;
varying float vPhase;
varying float vAlpha;
void main() {
  float h = 1.0 - gl_PointCoord.y;
  float cx = gl_PointCoord.x * 2.0 - 1.0;
  float w = mix(0.52, 0.03, pow(max(h, 0.0), 0.85));
  float wob = sin(h * 7.0 - uTime * 9.0 + vPhase * 5.0) * 0.14 * h;
  float edge = 1.0 - smoothstep(w * 0.32, w, abs(cx + wob));
  float vert = smoothstep(0.0, 0.12, h) * (1.0 - smoothstep(0.78, 1.0, h));
  float shape = edge * vert;
  if (shape < 0.02) discard;
  vec3 col = mix(vec3(0.95, 0.2, 0.03), vec3(1.0, 0.52, 0.07), smoothstep(0.05, 0.5, shape));
  col = mix(col, vec3(1.0, 0.88, 0.44), smoothstep(0.68, 0.96, shape));
  gl_FragColor = vec4(col, shape * uOpacity * vAlpha);
}
`;

const SMOKE_VERT = `
attribute float aSize;
attribute float aAlpha;
uniform float uScale;
varying float vAlpha;
void main() {
  vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = uScale * aSize / max(1.0, -mv.z);
  gl_Position = projectionMatrix * mv;
}
`;

const SMOKE_FRAG = `
uniform sampler2D uMap;
uniform vec3 uColor;
varying float vAlpha;
void main() {
  vec4 t = texture2D(uMap, gl_PointCoord);
  float a = t.a * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
}
`;

function createFireSystem(cx, cz, textures, bbqRy = 0.62) {
  const group = new THREE.Group();
  group.name = 'brasero-feu-et-fumee';

  // Coordonnées locales alignées exactement sur le scope du brasero (bbqRy)
  const ry = bbqRy, cr = Math.cos(ry), sr = Math.sin(ry);
  const toWorld = (lx, lz) => [cx + lx * cr + lz * sr, cz - lx * sr + lz * cr];

  // 1) Flammes (NormalBlending pour rester bien visibles sur le fond clair de jour ! 1 draw call)
  const nF = 27;
  const fPos = new Float32Array(nF * 3);
  const fPhase = new Float32Array(nF);
  const fScale = new Float32Array(nF);
  for (let i = 0; i < nF; i++) {
    const lx = ((i % 9) / 8 - 0.5) * 1.48 + Math.sin(i * 7.3) * 0.04;
    const lz = ((Math.floor(i / 9)) - 1) * 0.15 + Math.cos(i * 3.1) * 0.03;
    const [wx, wz] = toWorld(lx, lz);
    const sc = 0.8 + ((i * 37) % 11) * 0.026;
    fPos[i * 3] = wx;
    fPos[i * 3 + 1] = 1.07 + 0.44 * sc;
    fPos[i * 3 + 2] = wz;
    fPhase[i] = i * 1.618;
    fScale[i] = sc;
  }
  const fGeo = new THREE.BufferGeometry();
  fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  fGeo.setAttribute('aPhase', new THREE.BufferAttribute(fPhase, 1));
  fGeo.setAttribute('aScale', new THREE.BufferAttribute(fScale, 1));
  fGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 1.7, cz), 3.5);
  const flameMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSize: { value: 300 }, uOpacity: { value: 0.88 } },
    vertexShader: FIRE_VERT,
    fragmentShader: FIRE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const flamesPts = new THREE.Points(fGeo, flameMat);
  flamesPts.frustumCulled = false;
  group.add(flamesPts);

  // 2) Petites braises incandescentes qui s'envolent
  const nE = 36;
  const ePos = new Float32Array(nE * 3);
  for (let i = 0; i < nE; i++) {
    const [wx, wz] = toWorld(((i % 10) / 9 - 0.5) * 1.3, ((i % 5) / 4 - 0.5) * 0.45);
    ePos[i * 3] = wx; ePos[i * 3 + 1] = 1.1 + (i / nE) * 1.8; ePos[i * 3 + 2] = wz;
  }
  const eGeo = new THREE.BufferGeometry();
  eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
  eGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 2.5, cz), 5.0);
  const emberPtsMat = new THREE.PointsMaterial({
    map: textures.glow, color: '#FFA43B', size: 0.08, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const emberPts = new THREE.Points(eGeo, emberPtsMat);
  emberPts.frustumCulled = false;
  group.add(emberPts);

  // 3) Fumée douce montant sous l'abri chaume (Points shader -> 1 draw call)
  const nS = 20;
  const sPos = new Float32Array(nS * 3);
  const sSize = new Float32Array(nS);
  const sAlpha = new Float32Array(nS);
  for (let i = 0; i < nS; i++) {
    sPos[i * 3] = cx; sPos[i * 3 + 1] = 2.0 + i * 0.12; sPos[i * 3 + 2] = cz;
    sSize[i] = 0.8 + i * 0.08;
    sAlpha[i] = 0.2;
  }
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
  sGeo.setAttribute('aAlpha', new THREE.BufferAttribute(sAlpha, 1));
  sGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 3.0, cz), 6.0);
  const smokeMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: textures.smoke },
      uColor: { value: new THREE.Color('#E8E2D8') },
      uScale: { value: 850 },
    },
    vertexShader: SMOKE_VERT,
    fragmentShader: SMOKE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const smokePts = new THREE.Points(sGeo, smokeMat);
  smokePts.frustumCulled = false;
  group.add(smokePts);

  return {
    group, cx, cz, ry,
    flamesPts, flameMat,
    emberPts, emberPtsMat, nE,
    smokePts, smokeMat, nS,
    toWorld,
  };
}

/* ================================================================= */
/* 4. LA COUR EXTÉRIEURE : PAÏLOTES 4 PANS, FÛTS, GUIRLANDES & SOIRÉES */
/* ================================================================= */
export function buildCourtyard(b, m, fx) {
  const huts = [
    { cx: -9.6, cz: -39.6, radius: 3.3, postH: 3.0, peakH: 6.2, seed: 1 },
    { cx: 10.0, cz: -38.8, radius: 3.4, postH: 3.1, peakH: 6.4, seed: 2 },
    { cx: -10.2, cz: -51.2, radius: 3.4, postH: 3.1, peakH: 6.4, seed: 3 },
    { cx: 10.4, cz: -50.6, radius: 3.5, postH: 3.1, peakH: 6.5, seed: 4 },
  ];
  huts.forEach((h) => addPaillote(b, m, fx, h));

  // Lanternes rouges de lisière de cour (latérales, hors axe de vue de la caméra et de l'écran)
  b.pole(m.bambooBrown, -7.5, 4.18, -35.2, -3.9, 4.18, -35.2, 0.065, 8);
  b.pole(m.bambooBrown, 4.2, 4.18, -35.2, 8.1, 4.18, -35.2, 0.065, 8);
  for (const [lx, lz, cord] of [[-5.4, -35.2, 0.32], [5.5, -35.2, 0.32], [-5.8, -42.2, 0.36], [6.2, -42.8, 0.36]]) {
    b.pole(m.bambooBrown, lx < 0 ? -7.5 : 8.1, 4.12, lz, lx, 4.12, lz, 0.05, 6);
    const ly = 4.12 - (0.275 + cord);
    b.scope(lx, ly, lz, {}, () => addRedLantern(b, m, { cord }));
    fx.lanternPoints.push(new THREE.Vector3(lx, ly, lz));
  }

  // Fûts noirs peints de tasses de café et plateaux bois (terrasse-baril-cafe.jpg) bien visibles au 1er plan
  const barrelSpots = [
    { x: -2.4, z: -43.2 }, { x: 1.8, z: -46.0 }, { x: 3.6, z: -43.6 },
  ];
  barrelSpots.forEach((sp, idx) => {
    b.scope(sp.x, -0.012, sp.z, { ry: idx * 0.75 }, () => {
      addBarrelTable(b, m, { topRadius: 0.64 });
      for (let k = 0; k < 3; k++) {
        const a = k * ((Math.PI * 2) / 3) + 0.4;
        b.scope(Math.sin(a) * 1.08, 0, Math.cos(a) * 1.08, { ry: a + Math.PI }, () => addBarStool(b, m));
      }
      addTableDrink(b, m, 0.2, -0.14, true, 1.045);
      addTableDrink(b, m, -0.2, 0.16, false, 1.045);
    });
  });

  // Longues tables bois clair + chaises sur les côtés de la cour (encadrent l'écran sans jamais le masquer)
  for (const [tx, tz, ryt] of [[-5.4, -45.8, 0.22], [5.9, -48.6, -0.2]]) {
    b.scope(tx, -0.012, tz, { ry: ryt }, () => {
      addSlatTable(b, m, { w: 2.8, d: 1.0, h: 0.77 });
    });
    b.scope(tx, -0.012, tz, { ry: ryt }, () => {
      for (const dz of [-0.85, 0.0, 0.85]) {
        b.scope(dz, 0, 0.88, { ry: Math.PI }, () => addWoodSlatChair(b, m));
        b.scope(dz, 0, -0.88, { ry: 0 }, () => addWoodSlatChair(b, m));
      }
      for (const dx of [-0.8, 0.15, 0.9]) {
        b.scope(dx, 0.77, 0.08, { ry: dx * 0.6 }, () => addPlateOfFish(b, m));
      }
      addTableDrink(b, m, -0.4, -0.15, true, 0.77);
      addTableDrink(b, m, 0.5, 0.2, false, 0.77);
    });
  }

  // Bâtiment arrière en bois et bambou (bar arrière éclairé, photo 11)
  b.box(m.woodDark, 26, 4.5, 0.8, 0.4, 2.25, -57.8);
  addClaireVoieBox(b, m, 26, 2.4, 0.12, 0.4, 3.15, -57.32);
  m.bottleGlass.color.set('#2E5230');
  m.bottleGlass.userData.noCastShadow = true;
  m.bottleGlass.userData.batchGlobal = true;
  for (const wx of [-8.5, -5.8, 6.2, 8.9]) {
    // Ouverture de bar chaleureuse : cadre bois sombre, fond ambré lumineux doux, étagère et bouteilles posées dessus
    b.box(m.woodDark, 2.38, 1.6, 0.24, wx, 1.96, -57.28);
    const wPlane = new THREE.PlaneGeometry(2.08, 1.26);
    b.add(wPlane, m.barNiche, wx, 1.96, -57.15);
    wPlane.dispose();
    // Rebord / comptoir d'appui en bois où reposent les bouteilles
    b.box(m.wood, 2.38, 0.065, 0.34, wx, 1.34, -57.08);
    b.box(m.woodDark, 2.1, 0.045, 0.05, wx, 2.56, -57.1);
    b.box(m.woodDark, 0.06, 1.3, 0.06, wx, 1.96, -57.1);
    for (let k = 0; k < 8; k++) {
      const bxx = wx - 0.84 + k * 0.24;
      const bh = 0.3 + (k % 3) * 0.045;
      b.cylinder(m.bottleGlass, 0.038, 0.04, bh * 0.72, bxx, 1.375 + bh * 0.36, -57.05, {}, 8);
      b.cylinder(m.bottleGlass, 0.015, 0.024, bh * 0.28, bxx, 1.375 + bh * 0.86, -57.05, {}, 6);
    }
  }

  // Toit de chaume à deux pans du bâtiment arrière (avec franges de chaume et faîtage en boudin de paille)
  b.scope(0.4, 0, -58.6, { ry: Math.PI / 2 }, () => {
    const rfF = getSlopeSurface({
      xTop: 0, yTop: 7.05, xBot: -5.9, yBot: 5.25, zMin: -14.2, zMax: 14.2,
      uvScaleU: 3.2, uvScaleV: 2.6, facingUp: true, segsSlope: 10, segsZ: 20, waveAmp: 0.03,
    });
    const rfB = getSlopeSurface({
      xTop: 0, yTop: 7.05, xBot: 5.9, yBot: 5.25, zMin: -14.2, zMax: 14.2,
      uvScaleU: 3.2, uvScaleV: 2.6, facingUp: true, segsSlope: 10, segsZ: 20, waveAmp: 0.03,
    });
    b.add(rfF, m.thatch, 0, 0, 0);
    b.add(rfB, m.thatch, 0, 0, 0);
    const ufF = getSlopeSurface({
      xTop: 0, yTop: 6.86, xBot: -5.85, yBot: 5.08,
      zMin: -14.2, zMax: 14.2, uvScaleU: 3.0, uvScaleV: 2.4, facingUp: false, segsSlope: 6, segsZ: 16, waveAmp: 0,
    });
    const ufB = getSlopeSurface({
      xTop: 0, yTop: 6.86, xBot: 5.85, yBot: 5.08,
      zMin: -14.2, zMax: 14.2, uvScaleU: 3.0, uvScaleV: 2.4, facingUp: false, segsSlope: 6, segsZ: 16, waveAmp: 0,
    });
    b.add(ufF, m.thatchUnder, 0, 0, 0);
    b.add(ufB, m.thatchUnder, 0, 0, 0);
  });
  addThatchRoll(b, m.thatchDark, 0.4, 7.1, -58.6, 28.8, 0.44, 'x');
  addThatchFringeBand(b, m, -13.8, 5.28, -52.7, 14.6, 5.28, -52.7, 0.64, 1.45);
  // Poutre support de l'auvent arrière sous lequel pendent les lanternes alignées (photo 11 !)
  b.pole(m.bambooBrown, -12.6, 4.62, -53.15, 13.4, 4.62, -53.15, 0.09, 8);
  for (let lx = -11; lx <= 12; lx += 2.3) {
    if (Math.abs(lx) < 4.8) continue; // aucune lanterne devant l'écran de projection !
    const cord = 0.42;
    const ly = 4.62 - (0.275 + cord);
    b.scope(lx, ly, -53.15, {}, () => addRedLantern(b, m, { cord }));
    fx.lanternPoints.push(new THREE.Vector3(lx, ly, -53.15));
  }

  // Écran de projection propre avec châssis et housse noire supérieure (photo 11)
  b.box(m.metalBlack, 0.11, 3.3, 0.11, -3.05, 1.65, -53.9);
  b.box(m.metalBlack, 0.11, 3.3, 0.11, 3.05, 1.65, -53.9);
  b.box(m.woodDark, 6.45, 0.13, 0.24, 0, 5.02, -54.0);
  b.box(m.metalBlack, 6.32, 3.42, 0.08, 0, 3.25, -54.03);

  const projMap = canvasTex(1024, 560, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#1C5B61');
    g.addColorStop(1, '#0F373B');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#E7B55B';
    ctx.lineWidth = 6;
    ctx.strokeRect(28, 28, w - 56, h - 56);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#F6D38B';
    ctx.font = 'italic 68px Georgia, serif';
    ctx.fillText('Café Delmar Cotonou', w / 2, 205);
    ctx.fillStyle = '#FBF3E4';
    ctx.font = '700 46px Georgia, serif';
    ctx.fillText('Soirées · Grillades · Bar · Musique', w / 2, 305);
    ctx.fillStyle = '#E7B55B';
    ctx.font = '600 36px Arial, sans-serif';
    ctx.fillText('Ouvert · Ferme à 02:00', w / 2, 405);
  });
  const projMat = new THREE.MeshStandardMaterial({
    map: projMap,
    emissive: new THREE.Color('#FFFFFF'),
    emissiveMap: projMap,
    emissiveIntensity: 0.5,
    roughness: 0.7,
  });
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 3.28), projMat);
  screenMesh.position.set(0, 3.25, -53.97);
  fx.sceneRoot.add(screenMesh);
  fx.projectionMat = projMat;

  // Vidéoprojecteur posé sur son meuble trolley devant l'écran (clin d'œil fidèle à la photo 11 !)
  b.scope(-0.25, 0.02, -40.6, { ry: 0.06 }, () => {
    b.box(m.tealPaint, 1.1, 0.05, 0.68, 0, 0.82, 0);
    b.box(m.wood, 1.05, 0.035, 0.64, 0, 0.45, 0);
    for (const [lx, lz] of [[-0.48, -0.28], [0.48, -0.28], [-0.48, 0.28], [0.48, 0.28]]) {
      b.pole(m.metalBlack, lx, 0.06, lz, lx, 0.82, lz, 0.018, 6);
      b.cylinder(m.metalBlack, 0.045, 0.045, 0.03, lx, 0.04, lz, { rz: Math.PI / 2 }, 8);
    }
    // Le vidéoprojecteur : boîtier crème compact + objectif brillant orienté vers l'écran (-Z)
    b.box(m.whitePlate, 0.36, 0.11, 0.27, 0, 0.9, 0);
    b.cylinder(m.metalChrome, 0.036, 0.036, 0.05, -0.08, 0.9, -0.15, { rx: Math.PI / 2 }, 14);
    b.cylinder(m.metalBlack, 0.028, 0.028, 0.052, -0.08, 0.9, -0.152, { rx: Math.PI / 2 }, 14);
  });

  // Guirlandes croisées en guingette au-dessus de la cour
  const poles = [
    [-12.6, -34.2], [13.0, -34.2], [-12.8, -42.2], [13.2, -42.2],
    [-12.8, -50.0], [13.2, -50.0], [-12.4, -55.5], [13.0, -55.5],
  ];
  poles.forEach(([px, pz]) => {
    b.cylinder(m.woodDark, 0.1, 0.12, 6.2, px, 3.1, pz, {}, 10);
  });
  addStringLights(b, m, fx, new THREE.Vector3(-12.6, 6.1, -34.2), new THREE.Vector3(13.2, 6.1, -42.2), 1.5);
  addStringLights(b, m, fx, new THREE.Vector3(13.0, 6.1, -34.2), new THREE.Vector3(-12.8, 6.1, -42.2), 1.5);
  addStringLights(b, m, fx, new THREE.Vector3(-12.8, 6.1, -42.2), new THREE.Vector3(13.2, 6.1, -50.0), 1.4);
  addStringLights(b, m, fx, new THREE.Vector3(13.2, 6.1, -42.2), new THREE.Vector3(-12.8, 6.1, -50.0), 1.4);
  addStringLights(b, m, fx, new THREE.Vector3(-12.8, 6.0, -50.0), new THREE.Vector3(13.0, 6.0, -55.5), 1.1);
  addStringLights(b, m, fx, new THREE.Vector3(13.2, 6.0, -50.0), new THREE.Vector3(-12.4, 6.0, -55.5), 1.1);
}

export function addSideTableSet(b, m, x, z) {
  b.scope(x, 0, z, {}, () => addLiveEdgeTable(b, m, { radius: 0.72, height: 0.74, legs: 'metal', seed: 12 }));
}
