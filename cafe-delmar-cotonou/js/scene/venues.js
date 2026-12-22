import * as THREE from '../vendor/three.module.min.js';
import {
  addLiveEdgeTable, addTerracottaChair, addWireChair, addBarrelTable, addBarStool,
  addPendantLamp, addRedLantern, addPlateOfFish, addTableDrink, addSlatTable,
} from './furniture.js';
import { addPaillote, buildSalonBambou, populateRoundTables } from './architecture.js';
import { addPalmTree, addPlanterBox, addBambooClump } from './nature.js';
import { createRandom } from './textures.js';

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Texture miroir de la boule disco (photo 2). */
function createDiscoMaterial() {
  const map = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#4B545E';
    ctx.fillRect(0, 0, w, h);
    const cell = 8;
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        const v = Math.floor(165 + Math.random() * 90);
        ctx.fillStyle = `rgb(${v},${Math.min(255, v + 5)},${Math.min(255, v + 14)})`;
        ctx.fillRect(x + 0.8, y + 0.8, cell - 1.6, cell - 1.6);
      }
    }
  });
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map, metalness: 0.92, roughness: 0.16, color: '#FFFFFF' });
}

/* ================================================================= */
/* 1. ENTRÉE : perron bambou, enseigne ronde Delmar, tableau menu, jardins */
/* ================================================================= */
export function buildEntranceAndGarden(b, m, fx, textures) {
  /* Portail d'entrée (z ≈ 16.8) */
  const gateZ = 16.6;
  for (const gx of [-3.4, 3.4]) {
    // Faisceau de poteaux de bambou massifs
    b.cylinder(m.bamboo, 0.16, 0.18, 4.6, gx, 2.3, gateZ, {}, 12);
    b.cylinder(m.bambooBrown, 0.11, 0.12, 4.3, gx + (gx < 0 ? -0.26 : 0.26), 2.15, gateZ + 0.18, {}, 10);
    b.cylinder(m.bamboo, 0.1, 0.12, 4.3, gx + (gx < 0 ? 0.24 : -0.24), 2.15, gateZ - 0.2, {}, 10);
    b.box(m.stoneBorder, 0.62, 0.35, 0.62, gx, 0.175, gateZ);

    // Lanternes murales de bienvenue
    b.scope(gx + (gx < 0 ? 0.6 : -0.6), 3.1, gateZ + 0.5, {}, () => addRedLantern(b, m, { cord: 0.4 }));
    fx.lanternPoints.push(new THREE.Vector3(gx + (gx < 0 ? 0.6 : -0.6), 3.1, gateZ + 0.5));
  }

  // Petit auvent à deux pans en paille au-dessus du portail d'entrée
  const porchRoofL = new THREE.BoxGeometry(4.9, 0.24, 5.4);
  b.add(porchRoofL, m.thatch, -1.95, 5.75, gateZ, { rz: 0.36 });
  porchRoofL.dispose();
  const porchRoofR = new THREE.BoxGeometry(4.9, 0.24, 5.4);
  b.add(porchRoofR, m.thatch, 1.95, 5.75, gateZ, { rz: -0.36 });
  porchRoofR.dispose();
  // Poutre transversale support de l'enseigne
  b.pole(m.bambooBrown, -3.8, 4.4, gateZ + 1.0, 3.8, 4.4, gateZ + 1.0, 0.14, 10);

  // Grande enseigne ronde Delmar suspendue (facette avant ET arrière toujours lisibles !)
  const signGroup = new THREE.Group();
  signGroup.name = 'enseigne-delmar-3d';
  signGroup.position.set(0, 3.65, gateZ + 1.15);
  const rimMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.46, 1.46, 0.16, 64), m.bambooBrown);
  rimMesh.rotation.x = Math.PI / 2;
  rimMesh.castShadow = true;
  signGroup.add(rimMesh);

  const faceFront = new THREE.Mesh(new THREE.CircleGeometry(1.43, 64), m.signFace);
  faceFront.position.z = 0.083;
  faceFront.userData.isLogoSign = true;
  signGroup.add(faceFront);

  const faceBack = new THREE.Mesh(new THREE.CircleGeometry(1.43, 64), m.signFace);
  faceBack.position.z = -0.083;
  faceBack.rotation.y = Math.PI;
  faceBack.userData.isLogoSign = true;
  signGroup.add(faceBack);

  // Deux tiges de suspension métalliques vers la poutre (à y=4.4 local +0.75)
  const rodGeo = new THREE.CylinderGeometry(0.014, 0.014, 1.7, 6);
  for (const rx of [-0.65, 0.65]) {
    const rod = new THREE.Mesh(rodGeo, m.metalBlack);
    rod.position.set(rx, 2.05, 0);
    rod.rotation.z = rx * 0.4;
    signGroup.add(rod);
  }
  // Positionne le bas de l'enseigne à ~2.2m du sol : caméra passe en douceur en dessous
  signGroup.position.y = 3.55;
  fx.sceneRoot.add(signGroup);
  fx.logoSignMesh = faceFront;
  fx.lampPoints.push(new THREE.Vector3(0, 3.55, gateZ + 1.25));

  // Tableau ardoise debout avec les spécialités (à droite de l'entrée, hors chemin)
  b.scope(4.55, 0, 19.8, { ry: -0.35 }, () => {
    b.box(m.woodDark, 1.18, 0.08, 0.5, 0, 0.04, 0);
    b.box(m.wood, 1.08, 1.55, 0.07, 0, 0.92, -0.06, { rx: -0.12 });
    b.add(new THREE.PlaneGeometry(0.94, 1.41), m.chalkMenu, 0, 0.92, -0.015, { rx: -0.12 });
    // Arrière du chevalet A
    b.box(m.wood, 1.05, 1.5, 0.05, 0, 0.88, -0.36, { rx: 0.28 });
  });

  // Arrière-plan verdoyant et bambous derrière la propriété (cache la ligne d'horizon nue)
  for (const [x, z, h] of [
    [-16, 24, 9], [15.5, 25, 8.5], [-18, 12, 10], [19, 11, 9.5],
    [-19, -4, 10], [22, -4, 10], [-20, -32, 11], [23, -28, 10],
    [-21, -46, 11], [22, -45, 10], [-14, -66, 11], [0, -68, 12], [15, -66, 10],
  ]) {
    addBambooClump(b, m, { x, z, height: h, culms: 10, spread: 2.4, seed: Math.round(Math.abs(x * z)) });
  }

  // Grands palmiers cocotiers autour de l'entrée et tout le long du jardin
  const palms = [
    { x: -8.5, z: 24, height: 8.5, leanX: -0.8, leanZ: 0.4, seed: 1 },
    { x: 9.4, z: 24.8, height: 9.2, leanX: 0.9, leanZ: -0.3, seed: 2 },
    { x: -12.5, z: 17.5, height: 10.5, leanX: -0.6, leanZ: 0.5, seed: 3 },
    { x: 13.6, z: 18.2, height: 9.8, leanX: 0.7, leanZ: 0.3, seed: 4 },
    { x: -4.6, z: 30.5, height: 8.8, leanX: -0.4, leanZ: 0.6, seed: 5 },
    { x: 5.2, z: 31, height: 9.4, leanX: 0.5, leanZ: 0.4, seed: 6 },
    // Palmiers de la cour des paillotes (comme sur la photo du palmier devant les toits de chaume)
    { x: 2.9, z: -42.5, height: 7.4, leanX: 0.7, leanZ: 0.1, seed: 7 },
    { x: -3.3, z: -49.5, height: 8.2, leanX: -0.6, leanZ: 0.2, seed: 8 },
    { x: -15, z: -36, height: 10.5, leanX: 0.6, leanZ: 0, seed: 9 },
    { x: 15.5, z: -35, height: 10.2, leanX: -0.5, leanZ: 0.3, seed: 10 },
    { x: -15.5, z: -49, height: 11, leanX: 0.8, leanZ: 0, seed: 11 },
    { x: 16, z: -52, height: 10.8, leanX: -0.7, leanZ: 0, seed: 12 },
    { x: -10, z: -63, height: 11.5, leanX: 0.5, leanZ: 0.3, seed: 13 },
    { x: 9.5, z: -64, height: 10.9, leanX: -0.5, leanZ: 0.2, seed: 14 },
    // Palmiers le long de la véranda (juste sous la lisière ouverte)
    { x: -10.8, z: 7.5, height: 8.4, leanX: -0.4, leanZ: 0.2, seed: 15 },
    { x: -11.5, z: 2, height: 8.9, leanX: 0.3, leanZ: -0.2, seed: 16 },
    { x: 13.2, z: 8, height: 9.2, leanX: 0.5, leanZ: 0, seed: 17 },
    { x: 13.5, z: -24, height: 9.6, leanX: -0.4, leanZ: 0.3, seed: 18 },
  ];
  palms.forEach((p) => addPalmTree(b, m, p));

  // Jardinières bois avec fougères et plantes vertes le long de l'allée d'entrée et de la salle
  const planters = [
    { x: -5.2, z: 23, w: 3.2, d: 0.9, ry: Math.PI / 2 },
    { x: -5.2, z: 19, w: 3.0, d: 0.9, ry: Math.PI / 2 },
    { x: 6.6, z: 23.2, w: 3.2, d: 0.9, ry: Math.PI / 2 },
    { x: 7.2, z: 18.8, w: 3.0, d: 0.9, ry: Math.PI / 2 },
    { x: -10.5, z: 12, w: 3.4, d: 1.0, ry: 0 },
    { x: -10.5, z: 4, w: 3.6, d: 1.0, ry: 0, flowers: true },
    { x: -10.5, z: -4, w: 3.4, d: 1.0, ry: 0 },
    // Petites touches vertes sur le côté droit avant le bar
    { x: 7.1, z: 12.2, w: 2.4, d: 0.8, ry: Math.PI / 2 },
    { x: 7.1, z: 4.2, w: 2.4, d: 0.8, ry: Math.PI / 2 },
    // Autour de la cour de paillotes
    { x: -6.6, z: -38.5, w: 2.6, d: 0.9, ry: 0.3, flowers: true },
    { x: 6.8, z: -41.5, w: 2.8, d: 0.9, ry: -0.2, flowers: true },
    { x: -6.2, z: -50, w: 2.6, d: 0.9, ry: 0.2, flowers: true },
    { x: 6.4, z: -52, w: 2.8, d: 0.9, ry: -0.3, flowers: true },
  ];
  planters.forEach((p, i) => addPlanterBox(b, m, { ...p, h: 0.5, lush: 16, seed: 50 + i }));

  // Clôtures de lattes de bambou sur le périmètre de la propriété (bambou naturel)
  for (let z = 28; z >= -64; z -= 2.5) {
    for (const fxX of [-15.2, 15.6]) {
      b.box(m.bambooSlats, 0.08, 2.1, 2.45, fxX, 1.15, z - 1.2);
      b.cylinder(m.bambooBrown, 0.07, 0.08, 2.5, fxX, 1.25, z, {}, 8);
    }
  }
  // Clôture côté rue avec ouverture centrale
  for (let x = -15; x <= 15; x += 2.5) {
    if (Math.abs(x) < 5.5) continue;
    b.box(m.bambooSlats, 2.45, 2.1, 0.08, x, 1.15, 29.5);
    b.cylinder(m.bambooBrown, 0.07, 0.08, 2.5, x + 1.2, 1.25, 29.5, {}, 8);
  }

  // Guirlandes lumineuses au-dessus du chemin d'entrée (ambiance nocturne)
  const stringZ = [26.5, 22.8, 19.4];
  stringZ.forEach((z0, idx) => {
    addStringLights(b, m, fx, new THREE.Vector3(-6.2, 4.5, z0), new THREE.Vector3(7.2, 4.7, z0 - 1.2), 1.0);
    // Poteaux porteurs
    b.cylinder(m.bambooBrown, 0.08, 0.1, 4.7, -6.2, 2.35, z0, {}, 8);
    b.cylinder(m.bambooBrown, 0.08, 0.1, 4.7, 7.2, 2.35, z0 - 1.2, {}, 8);
    void idx;
  });
}

function addStringLights(b, m, fx, pA, pB, sag = 1.3) {
  const curve = new THREE.QuadraticBezierCurve3(
    pA,
    new THREE.Vector3((pA.x + pB.x) / 2, Math.min(pA.y, pB.y) - sag * 2, (pA.z + pB.z) / 2),
    pB
  );
  const tube = new THREE.TubeGeometry(curve, 22, 0.009, 4, false);
  b.add(tube, m.metalBlack);
  tube.dispose();

  const bulbGeo = new THREE.SphereGeometry(0.048, 8, 6);
  const bulbs = Math.max(12, Math.floor(pA.distanceTo(pB) / 0.52));
  for (let i = 1; i < bulbs; i++) {
    const pt = curve.getPoint(i / bulbs);
    b.add(bulbGeo, m.bulbGlow, pt.x, pt.y - 0.05, pt.z);
    fx.bulbPoints.push(new THREE.Vector3(pt.x, pt.y - 0.05, pt.z));
  }
  bulbGeo.dispose();
}

/* ================================================================= */
/* 2. LE BAR EN BAMBOU ET COCKTAILS MAISON (photos 2 & 6)               */
/* Comptoir en x ≈ 5.35, z de -4.2 à -13.2                             */
/* ================================================================= */
export function buildBar(b, m, fx, scene) {
    const barX = 5.35;
  const zMin = -13.2;
  const zMax = -4.2;
  const len = zMax - zMin;
  const zMid = (zMin + zMax) / 2;
  const counterTopY = 1.12;

  // Corps du comptoir (panneaux de bois chauds et baguettes de bambou verticales comme photo 2)
  b.box(m.woodDark, 1.15, 1.02, len, barX, 0.51, zMid);
  // Façades côté salle : baguettes verticales de bambou
  for (let z = zMin + 0.08; z <= zMax - 0.08; z += 0.13) {
    b.cylinder(m.bambooBrown, 0.042, 0.042, 1.0, barX - 0.62, 0.5, z, {}, 6);
  }
  b.box(m.wood, 0.08, 0.08, len + 0.1, barX - 0.64, 1.0, zMid);
  b.box(m.wood, 0.08, 0.12, len + 0.1, barX - 0.64, 0.06, zMid);
  // Repose-pieds métallique devant le bar
  b.pole(m.metalBlack, barX - 0.78, 0.2, zMin, barX - 0.78, 0.2, zMax, 0.025, 8);

  // Grand plateau en bois clair épais du comptoir
  b.box(m.woodLight, 1.42, 0.09, len + 0.35, barX - 0.05, counterTopY - 0.045, zMid);
  b.box(m.slabTop, 1.2, 0.012, len + 0.2, barX - 0.05, counterTopY + 0.005, zMid);

  // Paroi arrière du bar en claire-voie de bambou brun (derrière les étagères)
  b.box(m.woodDark, 0.24, 3.6, len + 0.8, 7.62, 1.8, zMid);
  b.box(m.bambooSlats, 0.1, 3.45, len + 0.6, 7.46, 1.75, zMid);

  // Étagères rétroéclairées ambrées (photo 2 : niches lumineuses chaudes derrière les bouteilles)
  const shelfLevels = [1.28, 1.95, 2.62, 3.25];
  for (const sy of shelfLevels) {
    b.box(m.wood, 0.48, 0.055, len - 0.4, 7.18, sy, zMid);
  }
  // Panneaux LED ambrés lumineux derrière les bouteilles
  for (const ly of [1.62, 2.28, 2.95]) {
    b.box(m.barShelfGlow, 0.04, 0.58, len - 0.7, 7.38, ly, zMid);
  }
  // Montants verticaux du meuble de bar
  for (let z = zMax - 0.25; z >= zMin + 0.2; z -= 1.48) {
    b.box(m.woodDark, 0.45, 2.3, 0.07, 7.18, 2.25, z);
  }
  // Liserés lumineux sous chaque étagère
  for (const sy of [1.25, 1.92, 2.59]) {
    b.box(m.bulbGlow, 0.02, 0.018, len - 0.6, 7.0, sy - 0.025, zMid);
  }

  // Bouteilles du bar (InstancedMesh = 1 seul appel de dessin pour 54 bouteilles !)
  const positions = [];
  for (let row = 0; row < 3; row++) {
    const shelfY = shelfLevels[row] + 0.03;
    for (let i = 0; i < 18; i++) {
      if ((i + row * 3) % 7 === 0) continue; // petits espaces naturels
      const z = zMin + 0.65 + i * ((len - 1.3) / 17) + ((i % 3) - 1) * 0.04;
      positions.push([7.12, shelfY, z, row, i]);
    }
  }
  const bottleColors = ['#24421D', '#6A3B14', '#8A2018', '#C79B35', '#234B56', '#3E2519', '#D8C9A6'];
  const bodyGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.27, 10);
  bodyGeo.translate(0, 0.135, 0);
  const neckGeo = new THREE.CylinderGeometry(0.015, 0.024, 0.12, 8);
  neckGeo.translate(0, 0.33, 0);
  const bottleMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.2, metalness: 0.15 });
  const neckMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.22, metalness: 0.2 });

  const bodies = new THREE.InstancedMesh(bodyGeo, bottleMat, positions.length);
  const necks = new THREE.InstancedMesh(neckGeo, neckMat, positions.length);
  const dummy = new THREE.Object3D();
  positions.forEach(([x, y, z, row, i], idx) => {
    dummy.position.set(x, y, z);
    const s = 0.92 + ((i * 7 + row) % 5) * 0.04;
    dummy.scale.set(1, s, 1);
    dummy.updateMatrix();
    bodies.setMatrixAt(idx, dummy.matrix);
    necks.setMatrixAt(idx, dummy.matrix);
    const col = new THREE.Color(bottleColors[(i * 3 + row * 2) % bottleColors.length]);
    bodies.setColorAt(idx, col);
    necks.setColorAt(idx, col.clone().multiplyScalar(1.15));
  });
  bodies.castShadow = false;
  necks.castShadow = false;
  bodies.name = 'bar-bouteilles-corps';
  fx.sceneRoot.add(bodies);
  fx.sceneRoot.add(necks);

  // Machine à café espresso chromée (photo 2 à gauche du bar) sur le comptoir arrière
  b.scope(6.5, counterTopY, -5.3, { ry: -Math.PI / 2 }, () => {
    b.box(m.metalChrome, 0.62, 0.42, 0.46, 0, 0.21, 0);
    b.box(m.metalBlack, 0.64, 0.08, 0.48, 0, 0.45, 0);
    b.box(m.metalChrome, 0.58, 0.08, 0.05, 0, 0.15, 0.23);
    // Porte-filtres et tasses posées en dessus
    for (const gx of [-0.16, 0.16]) {
      b.cylinder(m.metalBlack, 0.045, 0.045, 0.06, gx, 0.12, 0.25, {}, 10);
      b.cylinder(m.woodDark, 0.018, 0.018, 0.14, gx, 0.12, 0.32, { rx: Math.PI / 2 }, 8);
    }
    for (const cx of [-0.2, -0.06, 0.08, 0.2]) {
      b.cylinder(m.whitePlate, 0.038, 0.028, 0.065, cx, 0.52, 0, {}, 10);
    }
  });

  // Carafe, seau à glace, plateau de limes fraîches sur comptoir
  b.cylinder(m.metalChrome, 0.09, 0.075, 0.24, 6.4, counterTopY + 0.12, -9.4, {}, 14);
  b.cylinder(m.woodLight, 0.16, 0.13, 0.06, 5.2, counterTopY + 0.03, -9.8, {}, 14);
  for (let k = 0; k < 7; k++) {
    const a = k * 0.9;
    const lg = new THREE.SphereGeometry(0.045, 8, 6);
    b.add(lg, m.limeRind, 5.2 + Math.cos(a) * 0.075, counterTopY + 0.08, -9.8 + Math.sin(a) * 0.075);
    lg.dispose();
  }

  // Les TROIS cocktails emblématiques de la photo 6 alignés sur le comptoir devant la caméra !
  const signatureSpots = [
    { x: 4.95, z: -6.95, liquid: m.liquidRed },      // boisson rouge fruits rouges (gauche)
    { x: 4.9, z: -7.58, liquid: m.liquidGreen },     // boisson vert pâle menthe-citron vert (milieu)
    { x: 4.85, z: -8.21, liquid: m.liquidRed },      // deuxième rouge coral (droite, comme photo 6)
  ];
  signatureSpots.forEach((sp, idx) => addSignatureCocktail(b, m, sp.x, counterTopY, sp.z, sp.liquid, idx));

  // Tabourets hauts de bar (on laisse libre le passage visuel vers les 3 cocktails !)
  for (const z of [-4.75, -5.75, -10.4, -11.5, -12.6]) {
    b.scope(4.0, 0, z, { ry: Math.PI / 2 }, () => addBarStool(b, m));
  }

  // Boule disco argentée suspendue sous la charpente de bambou (photo 2)
  const discoMat = createDiscoMaterial();
  const discoBall = new THREE.Mesh(new THREE.SphereGeometry(0.4, 28, 20), discoMat);
  discoBall.position.set(5.85, 3.55, -7.55);
  discoBall.castShadow = false;
  fx.sceneRoot.add(discoBall);
  b.cylinder(m.metalBlack, 0.008, 0.008, 1.5, 5.85, 4.95, -7.55, {}, 6);
  fx.discoBall = discoBall;

  // PointLight ambre dédiée au bar (illumine verres, carafe et bois chaud le soir)
  const barLight = new THREE.PointLight('#FFA447', 6, 14, 1.6);
  barLight.position.set(5.9, 2.55, -7.5);
  fx.sceneRoot.add(barLight);
  fx.barLight = barLight;
  fx.lampPoints.push(new THREE.Vector3(5.9, 3.1, -7.5));
}

/** Verre à pied ou tulipe sur pied court avec liquide, mousse blanche, menthe et paille jaune (photo 6). */
function addSignatureCocktail(b, m, x, baseY, z, liquidMat, variant = 0) {
  b.scope(x, baseY, z, { ry: variant * 0.8 }, () => {
    // Pied et tige du verre (style grand verre à pied de la photo 6)
    b.cylinder(m.glassClear, 0.06, 0.065, 0.016, 0, 0.008, 0, {}, 18);
    b.cylinder(m.glassClear, 0.013, 0.013, 0.085, 0, 0.056, 0, {}, 12);

    // Coupe tulipe en LatheGeometry
    const glassGeo = addSignatureCocktail.geo || (addSignatureCocktail.geo = new THREE.LatheGeometry([
      new THREE.Vector2(0.0, 0),
      new THREE.Vector2(0.04, 0.005),
      new THREE.Vector2(0.062, 0.035),
      new THREE.Vector2(0.07, 0.1),
      new THREE.Vector2(0.064, 0.19),
      new THREE.Vector2(0.057, 0.255),
      new THREE.Vector2(0.059, 0.26),
    ], 24));
    b.add(glassGeo, m.glassClear, 0, 0.095, 0);

    // Liquide coloré à l'intérieur
    const liqGeo = addSignatureCocktail.liqGeo || (addSignatureCocktail.liqGeo = new THREE.LatheGeometry([
      new THREE.Vector2(0.0, 0),
      new THREE.Vector2(0.036, 0.004),
      new THREE.Vector2(0.057, 0.032),
      new THREE.Vector2(0.065, 0.1),
      new THREE.Vector2(0.06, 0.165),
      new THREE.Vector2(0.0, 0.165),
    ], 20));
    b.add(liqGeo, liquidMat, 0, 0.1, 0);

    // Calotte mousseuse crémeuse sur le dessus (visible sur les 3 verres de la photo 6 !)
    const foamGeo = addSignatureCocktail.foamGeo || (addSignatureCocktail.foamGeo = new THREE.SphereGeometry(1, 16, 10));
    b.add(foamGeo, m.foam, 0, 0.262, 0, { sx: 0.058, sy: 0.036, sz: 0.058 });
    b.cylinder(m.foam, 0.058, 0.06, 0.035, 0, 0.25, 0, {}, 18);

    // Paille jaune vif penchée vers le haut
    b.cylinder(m.strawYellow, 0.007, 0.007, 0.26, 0.026, 0.31, 0.01, { rz: -0.24, rx: 0.08 }, 8);

    // Petite branche de menthe fraîche posée dans la mousse
    for (let k = 0; k < 4; k++) {
      const a = k * 1.5 + 0.3;
      b.add(foamGeo, m.mint, -0.022 + Math.cos(a) * 0.026, 0.305 + (k % 2) * 0.016, Math.sin(a) * 0.026, {
        sx: 0.028,
        sy: 0.008,
        sz: 0.015,
        ry: a,
        rz: 0.35,
      });
    }
  });
}

/* ================================================================= */
/* 3. LES GRILLADES AU FEU DE BOIS (dans la baie ouverte à gauche, z=-12..-22) */
/* ================================================================= */
export function buildGrillTerrace(b, m, fx, textures) {
  // Abri-paillote du brasero sur la gauche (x ∈ [-15.5, -8.2], z ∈ [-21.5, -13.5])
  const gcX = -12.0;
  const gcZ = -17.8;
  for (const [px, pz] of [[-15.2, -21.2], [-15.2, -14.2], [-8.8, -21.2], [-8.8, -14.2]]) {
    b.cylinder(m.bambooBrown, 0.12, 0.14, 3.8, px, 1.9, pz, {}, 10);
  }
  // Toit paille à deux pans au-dessus du grill
  const gl = new THREE.BoxGeometry(4.6, 0.26, 8.8);
  b.add(gl, m.thatch, -13.65, 4.65, gcZ, { rz: 0.36 });
  gl.dispose();
  const gr = new THREE.BoxGeometry(4.6, 0.26, 8.8);
  b.add(gr, m.thatch, -10.35, 4.65, gcZ, { rz: -0.36 });
  gr.dispose();
  b.cylinder(m.thatchDark, 0.28, 0.28, 8.9, gcX, 5.35, gcZ, { rx: Math.PI / 2 }, 10);

  // Barbecue en briques apparentes (maçonnerie de cuisson au feu de bois)
  b.scope(-11.4, 0, -19.0, { ry: 0.62 }, () => {
    // Rangées de briques visibles
    for (let r = 0; r < 8; r++) {
      const y = 0.08 + r * 0.11;
      const off = (r % 2) * 0.14;
      for (let k = -3; k <= 3; k++) {
        b.box(m.brick, 0.25, 0.1, 0.85, k * 0.28 + off * 0.5 - 0.05, y, 0);
      }
    }
    // Larges dalles de pierre en couronnement
    b.box(m.stoneBorder, 2.05, 0.08, 1.02, 0, 0.94, 0);
    // Lit de braises incandescentes
    b.box(m.emberGlow, 1.72, 0.04, 0.74, 0, 0.995, 0);
    // Grille en fer forgé (barreaux fins)
    for (let gx = -0.78; gx <= 0.78; gx += 0.085) {
      b.cylinder(m.metalGrill, 0.009, 0.009, 0.86, gx, 1.05, 0, { rx: Math.PI / 2 }, 5);
    }
    b.box(m.metalGrill, 1.8, 0.025, 0.03, 0, 1.05, -0.41);
    b.box(m.metalGrill, 1.8, 0.025, 0.03, 0, 1.05, 0.41);

    // 4 poissons entiers qui cuisent sur la grille, marqués au feu
    const fishG = new THREE.SphereGeometry(1, 16, 10);
    for (let i = 0; i < 4; i++) {
      const fx0 = -0.58 + i * 0.39;
      b.add(fishG, m.fishSkin, fx0, 1.11, 0.02, { sx: 0.085, sy: 0.045, sz: 0.28, ry: 0.08 * (i - 1) });
      b.box(m.fishSkin, 0.11, 0.014, 0.1, fx0, 1.1, -0.29);
      for (let st = -2; st <= 2; st++) {
        b.box(m.metalGrill, 0.1, 0.004, 0.01, fx0, 1.155, st * 0.07, { ry: 0.35 });
      }
    }
    fishG.dispose();

    // Cheminée / houppier d'ardoise arrière simple
  });

  // Lumière de feu vacillante (PointLight orange chaude)
  const fireLight = new THREE.PointLight('#FF6E24', 8, 13, 1.6);
  fireLight.position.set(-10.6, 1.45, -18.0);
  fx.sceneRoot.add(fireLight);
  fx.fireLight = fireLight;

  // Petites flammes animées et braises montant du grill
  const flameMat = new THREE.MeshBasicMaterial({ color: '#FF9E2C', transparent: true, opacity: 0.88 });
  const flameCoreMat = new THREE.MeshBasicMaterial({ color: '#FFE066', transparent: true, opacity: 0.9 });
  fx.flames = [];
  for (let i = 0; i < 8; i++) {
    const fm = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.36, 7), i % 2 === 0 ? flameMat : flameCoreMat);
    fm.position.set(-10.9 + (i % 4) * 0.22, 1.23, -18.15 + Math.floor(i / 4) * 0.25);
    fm.userData.phase = i * 1.3;
    fx.sceneRoot.add(fm);
    fx.flames.push(fm);
  }

  // Sprites de fumée douce montant du brasero
  fx.smokeSprites = [];
  for (let i = 0; i < 12; i++) {
    const sm = new THREE.SpriteMaterial({
      map: textures.smoke,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      color: '#EFE9DF',
    });
    const sprite = new THREE.Sprite(sm);
    sprite.userData.offset = i / 12;
    sprite.position.set(-10.8, 1.5, -18.0);
    fx.sceneRoot.add(sprite);
    fx.smokeSprites.push(sprite);
  }

  // Table de dressage généreuse avec les vraies compositions des photos 9 & unnamed.jpg !
  // Placée juste dans l'ouverture de la véranda côté gauche, bien dans le cadre de la caméra Chapitre 4.
  b.scope(-8.35, 0, -16.15, { ry: 0.52 }, () => {
    addSlatTable(b, m, { w: 3.1, d: 1.25, h: 0.86 });
    // 6 assiettes de poisson braisé garnies disposées avec soin
    const spots = [
      [-1.05, 0.28], [0.0, 0.3], [1.05, 0.28],
      [-1.05, -0.33], [0.0, -0.32], [1.05, -0.33],
    ];
    spots.forEach(([px, pz], idx) => {
      b.scope(px, 0.865, pz, { ry: idx * 0.9 }, () => addPlateOfFish(b, m));
    });
    // Grandes écuelles de sauces rouges et vertes au centre comme sur la photo réelle
    for (const [bx, bz, smat] of [[-0.42, 0.0, m.sauceOrange], [0.42, 0.0, m.sauceGreen]]) {
      b.cylinder(m.whitePlate, 0.075, 0.055, 0.085, bx, 0.905, bz, {}, 16);
      b.cylinder(smat, 0.066, 0.06, 0.012, bx, 0.95, bz, {}, 16);
    }
    // Planche de bois à découper avec citrons verts frais
    b.box(m.woodDark, 0.42, 0.03, 0.28, 1.42, 0.875, -0.02);
  });

  // Présentoir garni à l'entrée du hall sous la véranda (quelques assiettes prêtes sur table haute)
  b.scope(2.6, 0, -11.0, { ry: -0.3 }, () => {
    // Guéridon de service à gauche du couloir, hors trajectoire
  });
  // Deux tables dressées dans le salon bambou pour l'appétit en Chapitre 5
  for (const zc of [-24.6, -29.3]) {
    for (const dz of [-1.1, 0.2, 1.2]) {
      b.scope(-5.65, 0.77, zc + dz, { ry: dz * 0.8 }, () => addPlateOfFish(b, m));
    }
    addTableDrink(b, m, -5.4, zc - 0.5, true);
    addTableDrink(b, m, -5.85, zc + 0.8, false);
  }
  // Dresser aussi quelques tables rondes de la véranda
  for (const [tx, tz] of [[4.5, 11.6], [4.6, 6.4], [4.5, 1.2], [4.6, -15.8]]) {
    addTableDrink(b, m, tx - 0.2, tz + 0.15, true);
    addTableDrink(b, m, tx + 0.22, tz - 0.2, false);
    b.cylinder(m.whitePlate, 0.12, 0.1, 0.02, tx, 0.78, tz, {}, 18);
  }
}

/* ================================================================= */
/* 4. LA COUR EXTÉRIEURE : PAÏLOTES, BARILS CAFÉ, LANTERNES & SOIRÉES   */
/* (photos 10, 11 et 12)                                               */
/* ================================================================= */
export function buildCourtyard(b, m, fx) {
  // Quatre grandes paillotes autour de la cour sablée (comme la photo 11)
  const huts = [
    { cx: -9.6, cz: -39.6, radius: 3.3, postH: 3.0, peakH: 6.2, seed: 1 },
    { cx: 10.0, cz: -38.8, radius: 3.4, postH: 3.1, peakH: 6.4, seed: 2 },
    { cx: -10.2, cz: -51.2, radius: 3.4, postH: 3.1, peakH: 6.4, seed: 3 },
    { cx: 10.4, cz: -50.6, radius: 3.5, postH: 3.1, peakH: 6.5, seed: 4 },
  ];
  huts.forEach((h) => addPaillote(b, m, fx, h));

  // Grandes lanternes rouges suspendues à l'entrée du hall vers la cour
  for (const [lx, lz] of [[-3.2, -32.5], [3.6, -32.5], [-5.8, -35.2], [6.0, -35.2]]) {
    b.scope(lx, 2.75, lz, {}, () => addRedLantern(b, m, { cord: 0.7 }));
    fx.lanternPoints.push(new THREE.Vector3(lx, 2.75, lz));
  }

  // Tables hautes sur fûts peints de tasses de café (photo 10 & 12) — flanquent l'allée centrale
  const barrelSpots = [
    { x: -4.3, z: -37.2 },
    { x: 4.7, z: -37.6 },
    { x: -4.0, z: -44.0 },
    { x: 4.2, z: -45.2 },
  ];
  barrelSpots.forEach((sp, idx) => {
    b.scope(sp.x, 0, sp.z, { ry: idx * 0.6 }, () => {
      addBarrelTable(b, m, { topRadius: 0.64 });
      for (let k = 0; k < 3; k++) {
        const a = k * ((Math.PI * 2) / 3) + 0.4;
        b.scope(Math.sin(a) * 1.05, 0, Math.cos(a) * 1.05, { ry: a + Math.PI }, () => addBarStool(b, m));
      }
    });
  });

  // Des tables banquettes de bois dans la cour (photo 11) de chaque côté de l'axe
  for (const [tx, tz] of [[-3.8, -48.5], [4.0, -47.5]]) {
    b.scope(tx, 0, tz, { ry: Math.PI / 2 + 0.12 }, () => {
      addSlatTable(b, m, { w: 2.8, d: 1.0, h: 0.77 });
    });
    for (const dz of [-1.0, 0.0, 1.0]) {
      b.scope(tx - 0.85, 0, tz + dz, { ry: Math.PI / 2 }, () => addTerracottaChair(b, m, 0));
      b.scope(tx + 0.85, 0, tz + dz, { ry: -Math.PI / 2 }, () => addTerracottaChair(b, m, 1));
    }
  }

  // Grand écran de projection et bâtiment arrière éclairé (photo 11 : écran + lanternes rouges + fenêtres chaudes)
  // Bâtiment arrière en bois et bambou sur fond de cour (z = -57.5)
  b.box(m.woodDark, 26, 4.6, 0.8, 0.4, 2.3, -57.8);
  b.box(m.bambooSlats, 26, 2.6, 0.16, 0.4, 3.2, -57.35);
  // Fenêtres/bar arrière lumineux chauds orange
  for (const wx of [-8.5, -5.8, 6.2, 8.9]) {
    b.box(m.wood, 2.3, 1.5, 0.2, wx, 2.0, -57.25);
    b.box(m.barShelfGlow, 2.0, 1.25, 0.08, wx, 2.0, -57.12);
    // Silhouettes de bouteilles devant la fenêtre lumineuse
    for (let k = 0; k < 7; k++) {
      b.cylinder(m.metalGrill, 0.045, 0.045, 0.34, wx - 0.8 + k * 0.26, 1.78, -57.04, {}, 8);
    }
  }
  // Grand toit en chaume du bâtiment arrière avec lanternes rouges alignées sous l'avant-toit
  const rearRoofF = new THREE.BoxGeometry(28, 0.38, 6.6);
  b.add(rearRoofF, m.thatch, 0.4, 6.2, -56.2, { rx: 0.32 });
  rearRoofF.dispose();
  const rearRoofB = new THREE.BoxGeometry(28, 0.38, 6.6);
  b.add(rearRoofB, m.thatch, 0.4, 6.2, -61.0, { rx: -0.32 });
  rearRoofB.dispose();
  b.cylinder(m.thatchDark, 0.45, 0.45, 28.2, 0.4, 7.05, -58.6, { rz: Math.PI / 2 }, 12);

  // Rangée de lanternes rouges sous l'auvent arrière (exactement comme photo 11 à droite !)
  for (let lx = -11; lx <= 12; lx += 2.3) {
    b.scope(lx, 3.85, -53.2, {}, () => addRedLantern(b, m, { cord: 0.5 }));
    fx.lanternPoints.push(new THREE.Vector3(lx, 3.85, -53.2));
  }

  // Écran blanc de projection sur chevalet (légèrement surélevé pour la soirée — photo 11)
  b.box(m.metalBlack, 0.12, 3.3, 0.12, -3.05, 1.65, -53.9);
  b.box(m.metalBlack, 0.12, 3.3, 0.12, 3.05, 1.65, -53.9);
  b.box(m.creamWall, 6.3, 3.4, 0.14, 0, 3.25, -54.0);

  // Image projetée sur l'écran (création chaleureuse « Soirées au Delmar »)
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
  screenMesh.position.set(0, 3.25, -53.92);
  fx.sceneRoot.add(screenMesh);
  fx.projectionMat = projMat;

  // Guirlandes lumineuses zébrant la cour extérieure au-dessus des tables
  const poles = [
    [-12.6, -34.2], [13.0, -34.2], [-12.8, -42.2], [13.2, -42.2],
    [-12.8, -50.0], [13.2, -50.0], [-12.4, -55.5], [13.0, -55.5],
  ];
  poles.forEach(([px, pz]) => {
    b.cylinder(m.woodDark, 0.1, 0.12, 6.2, px, 3.1, pz, {}, 10);
  });
  // Strands croisés en guingette
  addStringLights(b, m, fx, new THREE.Vector3(-12.6, 6.1, -34.2), new THREE.Vector3(13.2, 6.1, -42.2), 1.5);
  addStringLights(b, m, fx, new THREE.Vector3(13.0, 6.1, -34.2), new THREE.Vector3(-12.8, 6.1, -42.2), 1.5);
  addStringLights(b, m, fx, new THREE.Vector3(-12.8, 6.1, -42.2), new THREE.Vector3(13.2, 6.1, -50.0), 1.4);
  addStringLights(b, m, fx, new THREE.Vector3(13.2, 6.1, -42.2), new THREE.Vector3(-12.8, 6.1, -50.0), 1.4);
  addStringLights(b, m, fx, new THREE.Vector3(-12.8, 6.0, -50.0), new THREE.Vector3(13.0, 6.0, -55.5), 1.1);
  addStringLights(b, m, fx, new THREE.Vector3(13.2, 6.0, -50.0), new THREE.Vector3(-12.4, 6.0, -55.5), 1.1);

  // L'éclairage nocturne de la cour est assuré par courtyardLight dans world.js (budget de 5 PointLights).
}

/** Petit cadre en bois posé sur une table basse au couloir (utilisé par world.js). */
export function addSideTableSet(b, m, x, z) {
  b.scope(x, 0, z, {}, () => addLiveEdgeTable(b, m, { radius: 0.72, height: 0.74, legs: 'metal', seed: 12 }));
}
