import * as THREE from '../vendor/three.module.min.js';
import { cloneTexture } from './materials.js';
import { addPendantLamp, addRedLantern, addBanquetteBois, addSlatTable, addWireChair, addTerracottaChair } from './furniture.js';

/** Crée un plan incliné orienté le long de Z entre deux points (pour pans de toit en paille). */
function addRoofSlope(b, material, xA, yA, xB, yB, zStart, zEnd, thickness = 0.34, uvRepeat = [1, 1]) {
  const dx = xB - xA;
  const dy = yB - yA;
  const len = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx); // pente dans le plan XY
  const cx = (xA + xB) / 2;
  const cy = (yA + yB) / 2;
  const cz = (zStart + zEnd) / 2;
  const depth = Math.abs(zEnd - zStart);
  const g = new THREE.BoxGeometry(len, thickness, depth);
  // UV proportionnés pour que la paille garde une belle échelle
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * (len / 4), uv.getY(i) * (depth / 4));
  }
  b.add(g, material, cx, cy, cz, { rz: angle });
  g.dispose();
}

/** Triangle pignon en lattes de bambou (comme sur la photo de l'enseigne). */
function addBambooGable(b, m, xCenter, halfWidth, yBase, yPeak, z) {
  const g = new THREE.BufferGeometry();
  const vertices = new Float32Array([
    xCenter - halfWidth, yBase, z,
    xCenter + halfWidth, yBase, z,
    xCenter, yPeak, z,
  ]);
  g.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 3, 0, 1.5, 1.6], 2));
  g.computeVertexNormals();
  b.add(g, m.bambooSlats);
  g.dispose();
}

export function buildArchitecture(scene, b, m, textures, fx) {
  const arch = new THREE.Group();
  arch.name = 'architecture';
  scene.add(arch);

  // Halo group pour l'extérieur immédiat (créé sur place pour utiliser les meshes fusionnés ensuite)
  const geomGroup = new THREE.Group();
  geomGroup.name = 'restaurant-shell';
  arch.add(geomGroup);

  /* ================================================================= */
  /* SOLS : sable tropical partout + carrelage ardoise sous la paillote   */
  /* ================================================================= */
  const sandGround = new THREE.Mesh(new THREE.PlaneGeometry(130, 140), m.sand);
  sandGround.rotation.x = -Math.PI / 2;
  sandGround.position.set(0, -0.04, -15);
  sandGround.receiveShadow = true;
  arch.add(sandGround);

  // Dallage carrelage gris ardoise sombre (photo 1 : véranda)
  const slateFloorMat = new THREE.MeshStandardMaterial({
    map: cloneTexture(textures.slate, 5.5, 17),
    roughness: 0.68,
    color: '#DFE4E5',
  });
  const hallFloor = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.08, 48.5), slateFloorMat);
  hallFloor.position.set(0.3, -0.015, -8.75);
  hallFloor.receiveShadow = true;
  arch.add(hallFloor);

  // Chemin dallé de l'entrée jusqu'au pavillon
  const pathMat = new THREE.MeshStandardMaterial({
    map: cloneTexture(textures.slate, 2, 4),
    roughness: 0.75,
    color: '#D8CFC0',
  });
  const entrancePath = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.06, 17), pathMat);
  entrancePath.position.set(0, -0.01, 22.5);
  entrancePath.receiveShadow = true;
  arch.add(entrancePath);

  // Pas japonais / pierres dans la cour sablonneuse (photo 11)
  for (let z = -33; z >= -52; z -= 2.2) {
    b.box(m.stoneBorder, 1.5, 0.06, 1.0, (Math.round(Math.abs(z)) % 4 === 0 ? -0.35 : 0.35), -0.01, z, { ry: z * 0.1 });
  }

  /* ================================================================= */
  /* GRAND PAVILLON PRINCIPAL SOUS CHAUME (z de +15 à -33, x de -7.5 à +8.1) */
  /* ================================================================= */
  const hallXCenter = 0.3;
  const xLeftEave = -8.7;
  const xRightEave = 9.3;
  const yEave = 4.65;
  const yRidge = 8.6;
  const hallZFront = 15.5;
  const hallZBack = -33.0;

  // Les deux grands pans de toit en paille
  addRoofSlope(b, m.thatch, xLeftEave, yEave, hallXCenter, yRidge, hallZFront, hallZBack, 0.36);
  addRoofSlope(b, m.thatch, hallXCenter, yRidge, xRightEave, yEave, hallZFront, hallZBack, 0.36);

  // Faîtage rond en paille épaisse + poutre faîtière en bois
  b.cylinder(m.thatchDark, 0.48, 0.48, Math.abs(hallZFront - hallZBack) + 0.5, hallXCenter, yRidge + 0.15, (hallZFront + hallZBack) / 2,
    { rx: Math.PI / 2 }, 16);
  b.box(m.woodDark, 0.32, 0.36, Math.abs(hallZFront - hallZBack), hallXCenter, yRidge - 0.52, (hallZFront + hallZBack) / 2);

  // Chevrons inclinés en bois/bambou apparents sous le chaume (photo 1)
  for (let z = hallZFront - 0.6; z >= hallZBack + 0.4; z -= 1.65) {
    b.pole(m.bambooBrown, xLeftEave, yEave - 0.25, z, hallXCenter, yRidge - 0.55, z, 0.068, 7);
    b.pole(m.bambooBrown, hallXCenter, yRidge - 0.55, z, xRightEave, yEave - 0.25, z, 0.068, 7);
  }

  // Pannes longitudinales en bambou sur chaque versant (lignes parallèles caractéristiques de la photo 1)
  for (const t of [0.14, 0.3, 0.46, 0.62, 0.8, 0.95]) {
    const xl = hallXCenter + (xLeftEave - hallXCenter) * t;
    const yl = yRidge + (yEave - yRidge) * t - 0.56;
    const xr = hallXCenter + (xRightEave - hallXCenter) * t;
    const yr = yRidge + (yEave - yRidge) * t - 0.56;
    b.cylinder(m.bamboo, 0.075, 0.075, Math.abs(hallZFront - hallZBack), xl, yl, (hallZFront + hallZBack) / 2,
      { rx: Math.PI / 2 }, 8);
    b.cylinder(m.bamboo, 0.075, 0.075, Math.abs(hallZFront - hallZBack), xr, yr, (hallZFront + hallZBack) / 2,
      { rx: Math.PI / 2 }, 8);
  }

  // Bandeaux périphériques en claire-voie de bambou sous l'égout (très présents sur l'enseigne/photo 5)
  for (const xx of [xLeftEave + 0.05, xRightEave - 0.05]) {
    b.box(m.bambooSlats, 0.1, 0.48, Math.abs(hallZFront - hallZBack), xx, yEave - 0.16, (hallZFront + hallZBack) / 2);
  }

  // Pignons triangulaires en bambou à l'avant et à l'arrière
  addBambooGable(b, m, hallXCenter, hallXCenter - xLeftEave - 0.2, yEave - 0.05, yRidge - 0.6, hallZFront + 0.12);
  addBambooGable(b, m, hallXCenter, xRightEave - hallXCenter - 0.2, yEave - 0.05, yRidge - 0.6, hallZFront - 0.02);

  // Poteaux en bambou (regroupés par 3 tiges) et poutres transversales
  const leftPostZ = [14, 9.5, 5, 0.5, -4, -8.5, -12, -22, -26.5, -31]; // ouverture grill entre -12 et -22
  const rightPostZ = [14, 9.5, 5, 0.5, -4, -8.5, -13, -17.5, -22, -26.5, -31];

  const buildColumnCluster = (x, z) => {
    b.cylinder(m.bamboo, 0.13, 0.15, 4.7, x, 2.35, z, {}, 12);
    b.cylinder(m.bamboo, 0.085, 0.095, 4.3, x + 0.18, 2.15, z + 0.08, {}, 10);
    b.cylinder(m.bambooBrown, 0.075, 0.085, 3.9, x - 0.15, 1.95, z + 0.14, {}, 10);
    // Ligatures sombres à 2 hauteurs (laisses tressées)
    for (const ly of [1.1, 3.8]) {
      b.cylinder(m.woodDark, 0.2, 0.2, 0.09, x + 0.02, ly, z + 0.04, {}, 10);
    }
    // Contrefiche diagonale d'équerre du sommet du poteau vers le toit
    b.pole(m.bambooBrown, x, 3.5, z, x + (x < 0 ? 2.1 : -2.1), 5.2, z, 0.06, 8);
  };

  leftPostZ.forEach((z) => buildColumnCluster(-7.5, z));
  rightPostZ.forEach((z) => buildColumnCluster(8.1, z));

  // Longues sablières horizontales le long des rangées de poteaux
  for (const x of [-7.5, 8.1]) {
    b.cylinder(m.bambooBrown, 0.1, 0.1, 47, x, 4.55, -9, { rx: Math.PI / 2 }, 10);
  }

  // Entraits horizontaux transversaux + suspensions rotin chaudes le long de l'allée
  const beamZList = [13, 8.5, 4, -0.5, -5, -9.5, -14, -22.5, -27, -31.5];
  beamZList.forEach((z, idx) => {
    b.cylinder(m.wood, 0.12, 0.12, 16.4, 0.3, 4.85, z, { rz: Math.PI / 2 }, 10);
    // Suspension centrale en rotin tressé, comme sur la photo de la véranda
    b.scope(0.3, 4.85, z, {}, () => {
      const off = addPendantLamp(b, m, { drop: 1.25 + (idx % 2) * 0.25, radius: 0.36 });
      fx.lampPoints.push(new THREE.Vector3(0.3 + off.dx, 4.85 + off.dy, z + off.dz));
    });
    // Suspsensions secondaires décentrées pour rythmer la salle
    for (const lx of [-4.4, 4.6]) {
      b.scope(lx, 4.55, z - 2.2, {}, () => {
        const off = addPendantLamp(b, m, { drop: 1.05, radius: 0.28 });
        fx.lampPoints.push(new THREE.Vector3(lx + off.dx, 4.55 + off.dy, z - 2.2 + off.dz));
      });
    }
  });

  /* ================================================================= */
  /* MURS DE FRESCO BAMBOUS VERTS (photo 7)                               */
  /* Panneaux 5.0 m × 2.5 m (ratio 2:1 exact du canvas 1024×512)          */
  /* ================================================================= */
  const addMuralSection = (zFirstCenter, count) => {
    const startX = -7.65;
    // Longueur totale et position de la dalle basse / rail haut
    const totalLen = count * 5.0;
    const zCenter = zFirstCenter - (count - 1) * 2.5;
    // Plinthe et couronnement en bois
    b.box(m.woodDark, 0.2, 0.28, totalLen + 0.3, -7.6, 0.14, zCenter);
    b.box(m.wood, 0.24, 0.14, totalLen + 0.3, -7.6, 2.84, zCenter);
    // Mur arrière plein (couleur vert lime douce comme la photo 7)
    b.box(m.limeWall, 0.18, 2.6, totalLen, -7.7, 1.4, zCenter);
    // Claire-voie de bambou au-dessus de la fresque
    b.box(m.bambooSlats, 0.09, 1.5, totalLen, -7.62, 3.65, zCenter);

    for (let i = 0; i < count; i++) {
      const zc = zFirstCenter - i * 5.0;
      // Toile de fresque bambous tournée vers l'intérieur (+X)
      const pg = new THREE.PlaneGeometry(5.0, 2.5);
      b.add(pg, m.mural, -7.59, 1.5, zc, { ry: Math.PI / 2 });
      pg.dispose();
      // Montant bois vertical séparant deux panneaux
      b.box(m.wood, 0.12, 2.9, 0.12, -7.53, 1.45, zc + 2.5);
    }
    b.box(m.wood, 0.12, 2.9, 0.12, -7.53, 1.45, zFirstCenter - (count - 1) * 5.0 - 2.5);
  };

  // Section A : dès l'entrée jusqu'à l'ouverture grill (z = 13 à -12)
  addMuralSection(10.5, 5);

  /* ================================================================= */
  /* AMÉNAGEMENT INTÉRIEUR : tables en tranche de bois et chaises (photo 1) */
  /* Corridors laissés libres au centre (x ∈ [-2.4, +2.4]).              */
  /* ================================================================= */
  // Banquettes bois + coussins rouges contre le mur bambous (partie avant de la salle)
  for (const zc of [8.6, 3.4, -1.8, -7.0]) {
    b.scope(-6.95, 0, zc, { ry: Math.PI / 2 }, () => {
      addBanquetteBois(b, m, 4.1);
    });
    // Longue table bois devant la banquette (w dans Z)
    b.scope(-5.65, 0, zc, { ry: Math.PI / 2 }, () => {
      addSlatTable(b, m, { w: 3.6, d: 0.95, h: 0.77 });
      // Assiettes et boissons sur les tables (texturées proprement)
    });
    // Chaises fil de fer rouge / noir de l'autre côté de la table
    for (const dz of [-1.1, 0.15, 1.3]) {
      b.scope(-4.65, 0, zc + dz, { ry: -Math.PI / 2 }, () => addWireChair(b, m));
    }
    // Petits verres sur table
    b.cylinder(m.glassClear, 0.038, 0.033, 0.14, -5.7, 0.85, zc - 0.6, {}, 10);
    b.cylinder(m.glassClear, 0.038, 0.033, 0.14, -5.5, 0.85, zc + 0.7, {}, 10);
  }

  return { arch, geomGroup };
}

/** Tables rondes en tranche de bois + chaises variées (importé séparément pour éviter cycles lourds). */
export function populateRoundTables(b, m, addLiveEdgeTable) {
  const roundTables = [
    { x: 4.5, z: 11.6, r: 0.88, seed: 2, mix: 'terra' },
    { x: 4.6, z: 6.4, r: 0.88, seed: 3, mix: 'wire' },
    { x: 4.5, z: 1.2, r: 0.92, seed: 4, mix: 'mix' },
    { x: 4.6, z: -15.8, r: 0.92, seed: 6, mix: 'terra' },
    { x: 4.6, z: -20.8, r: 0.88, seed: 7, mix: 'mix' },
  ];
  roundTables.forEach((t, ti) => {
    b.scope(t.x, 0, t.z, { ry: ti * 0.8 }, () => {
      addLiveEdgeTable(b, m, { radius: t.r, height: 0.77, legs: t.mix === 'terra' ? 'metal' : 'wood', seed: t.seed });
    });
    // 4 chaises autour de chaque table, orientées vers le centre
    for (let k = 0; k < 4; k++) {
      const a = k * (Math.PI / 2) + 0.45 + ti * 0.3;
      const dist = t.r + 0.42;
      const cx = t.x + Math.sin(a) * dist;
      const cz = t.z + Math.cos(a) * dist;
      b.scope(cx, 0, cz, { ry: a + Math.PI }, () => {
        if (t.mix === 'terra') addTerracottaChair(b, m, k);
        else if (t.mix === 'wire') addWireChair(b, m);
        else if (k % 2 === 0) addTerracottaChair(b, m, k % 2);
        else addWireChair(b, m);
      });
    }
  });
}

/** Salon Bambou (fin de hall, z = -22 à -32, photo 7). */
export function buildSalonBambou(b, m, fx) {
  const totalLen = 10.0;
  const zCenter = -27.0;
  // Décors muraux vert bambou x = -7.6, longueur z de -22 à -32
  b.box(m.woodDark, 0.2, 0.28, totalLen + 0.3, -7.6, 0.14, zCenter);
  b.box(m.wood, 0.24, 0.14, totalLen + 0.3, -7.6, 2.84, zCenter);
  b.box(m.limeWall, 0.18, 2.6, totalLen, -7.7, 1.4, zCenter);
  b.box(m.bambooSlats, 0.09, 1.5, totalLen, -7.62, 3.65, zCenter);
  for (const zc of [-24.5, -29.5]) {
    const pg = new THREE.PlaneGeometry(5.0, 2.5);
    b.add(pg, m.mural, -7.59, 1.5, zc, { ry: Math.PI / 2 });
    pg.dispose();
  }
  b.box(m.wood, 0.12, 2.9, 0.12, -7.53, 1.45, -22.0);
  b.box(m.wood, 0.12, 2.9, 0.12, -7.53, 1.45, -27.0);
  b.box(m.wood, 0.12, 2.9, 0.12, -7.53, 1.45, -32.0);

  // Les fameuses banquettes bois à coussins rouges (photo 7)
  for (const zc of [-24.6, -29.3]) {
    b.scope(-6.95, 0, zc, { ry: Math.PI / 2 }, () => {
      addBanquetteBois(b, m, 4.2);
    });
    b.scope(-5.65, 0, zc, { ry: Math.PI / 2 }, () => {
      addSlatTable(b, m, { w: 3.7, d: 0.96, h: 0.77 });
    });
    for (const dz of [-1.15, 0.05, 1.25]) {
      b.scope(-4.65, 0, zc + dz, { ry: -Math.PI / 2 }, () => addWireChair(b, m));
    }
  }

  // Suspensions de salon dédiées juste au-dessus des tables
  for (const z of [-24.5, -29.5]) {
    b.scope(-5.4, 4.85, z, {}, () => {
      const off = addPendantLamp(b, m, { drop: 1.95, radius: 0.38 });
      fx.lampPoints.push(new THREE.Vector3(-5.4 + off.dx, 4.85 + off.dy, z + off.dz));
    });
  }
}

/* ================================================================= */
/* PAÏLOTES CONIQUES DE LA COUR EXTÉRIEURE (photo 11 & 12)              */
/* ================================================================= */
export function addPaillote(b, m, fx, { cx, cz, radius = 3.5, postH = 3.1, peakH = 6.4, seed = 0 }) {
  b.scope(cx, 0, cz, { ry: seed * 0.4 }, () => {
    const postRing = radius * 0.86;
    const sides = 8;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const px = Math.sin(a) * postRing;
      const pz = Math.cos(a) * postRing;
      b.cylinder(m.bamboo, 0.11, 0.13, postH + 0.2, px, (postH + 0.2) / 2, pz, {}, 10);
      // Anneau supérieur reliant les poteaux
      const a2 = ((i + 1) / sides) * Math.PI * 2;
      const nx = Math.sin(a2) * postRing;
      const nz = Math.cos(a2) * postRing;
      const mx = (px + nx) / 2;
      const mz = (pz + nz) / 2;
      const segLen = Math.hypot(nx - px, nz - pz);
      const segAng = Math.atan2(nx - px, nz - pz);
      b.cylinder(m.bambooBrown, 0.075, 0.075, segLen, mx, postH, mz, { ry: segAng, rx: Math.PI / 2 }, 8);
    }

    // Toit conique en chaume bien épais
    const roofR = radius * 1.38;
    const roofH = peakH - (postH - 0.3);
    const roofGeo = new THREE.ConeGeometry(roofR, roofH, 16, 3, true);
    const uv = roofGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 2.2);
    b.add(roofGeo, m.thatch, 0, (postH - 0.3) + roofH / 2, 0);
    roofGeo.dispose();

    // Intérieur du toit : chevrons convergents exacts du sommet vers les poteaux et anneaux de bambou
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const ex = Math.sin(a) * (roofR * 0.94);
      const ez = Math.cos(a) * (roofR * 0.94);
      b.pole(m.bambooBrown, 0, peakH - 0.25, 0, ex, postH - 0.45, ez, 0.055, 6);
    }
    for (const [rFrac, ry] of [[0.32, peakH - 0.8], [0.62, postH + 0.45]]) {
      const ringR = roofR * rFrac;
      const torusGeo = new THREE.TorusGeometry(ringR, 0.04, 6, 24);
      b.add(torusGeo, m.bambooBrown, 0, ry, 0, { rx: Math.PI / 2 });
      torusGeo.dispose();
    }

    // Petit chapeau de chaume tout en haut du faîtage
    b.cylinder(m.thatchDark, 0.12, 0.62, 0.85, 0, peakH + 0.2, 0, {}, 12);

    // Lanternes rouges suspendues sous chaque paillote
    for (let k = 0; k < 3; k++) {
      const la = (k / 3) * Math.PI * 2 + 0.5;
      const lx = Math.sin(la) * (postRing * 0.72);
      const lz = Math.cos(la) * (postRing * 0.72);
      const worldLX = cx + lx * Math.cos(seed * 0.4) + lz * Math.sin(seed * 0.4);
      const worldLZ = cz - lx * Math.sin(seed * 0.4) + lz * Math.cos(seed * 0.4);
      b.scope(lx, postH - 0.55, lz, {}, () => {
        addRedLantern(b, m, { cord: 0.3 });
      });
      fx.lanternPoints.push(new THREE.Vector3(worldLX, postH - 0.55, worldLZ));
    }

    // Table longue et bancs / chaises à l'intérieur de la paillote
    b.scope(0, 0, 0, { ry: Math.PI / 2 }, () => {
      addSlatTable(b, m, { w: 2.8, d: 1.05, h: 0.77 });
    });
    b.scope(0, 0, -1.15, { ry: 0 }, () => addBanquetteBois(b, m, 2.8));
    for (const cxo of [-0.85, 0.15, 1.05]) {
      b.scope(cxo, 0, 1.25, { ry: Math.PI }, () => addWireChair(b, m));
    }
  });
}
