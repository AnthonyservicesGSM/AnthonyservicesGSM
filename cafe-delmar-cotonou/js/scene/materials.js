import * as THREE from '../vendor/three.module.min.js';

export function cloneTexture(tex, rx = 1, ry = 1) {
  const t = tex.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

export function createMaterials(textures) {
  const std = (opts) => new THREE.MeshStandardMaterial(opts);

  const muralTex = cloneTexture(textures.mural, 1, 1);

  const m = {
    thatch: std({
      map: textures.thatch,
      bumpMap: textures.thatchBump,
      bumpScale: 0.09,
      roughness: 0.95,
      side: THREE.DoubleSide,
      color: '#E8CEA2',
    }),
    thatchDark: std({
      map: textures.thatch,
      bumpMap: textures.thatchBump,
      bumpScale: 0.08,
      roughness: 0.98,
      side: THREE.DoubleSide,
      color: '#B99C6B',
    }),
    wood: std({ map: textures.wood, roughness: 0.72, color: '#E8CBA8' }),
    woodLight: std({ map: textures.woodLight, roughness: 0.65, color: '#F5E0C2' }),
    woodDark: std({ map: textures.woodDark, roughness: 0.8, color: '#C9A983' }),
    slabTop: std({ map: textures.woodSlabTop, roughness: 0.52, color: '#FFFFFF' }),
    bark: std({ map: textures.bark, roughness: 0.95, color: '#B59778' }),
    bamboo: std({ map: textures.bambooPole, roughness: 0.68, color: '#EFE8B6' }),
    bambooBrown: std({ map: textures.bambooBrown, roughness: 0.76, color: '#E6CFA6' }),
    bambooSlats: std({ map: textures.bambooSlats, roughness: 0.82, color: '#F3E2C5' }),
    mural: std({ map: muralTex, roughness: 0.88 }),
    limeWall: std({ color: '#B9CF6C', roughness: 0.92 }),
    slate: std({ map: textures.slate, roughness: 0.72, color: '#D6DADB' }),
    sand: std({ map: textures.sand, roughness: 0.98, color: '#EAD9C2' }),
    stoneBorder: std({ color: '#7C756A', roughness: 0.92 }),
    brick: std({ color: '#9E4A2D', roughness: 0.92 }),
    mortar: std({ color: '#6B6257', roughness: 0.98 }),
    rattan: std({
      map: textures.rattan,
      roughness: 0.78,
      side: THREE.DoubleSide,
      emissive: new THREE.Color('#ff9b30'),
      emissiveIntensity: 0.08,
    }),
    redFabric: std({ color: '#B31F2B', roughness: 0.86 }),
    redFabricDark: std({ color: '#8E1520', roughness: 0.9 }),
    terracotta: std({ color: '#B96F62', roughness: 0.62, side: THREE.DoubleSide }),
    terracottaLight: std({ color: '#CA8577', roughness: 0.62, side: THREE.DoubleSide }),
    metalBlack: std({ color: '#1E2022', roughness: 0.45, metalness: 0.62 }),
    metalChrome: std({ color: '#D8DCE0', roughness: 0.22, metalness: 0.88 }),
    metalGrill: std({ color: '#2D2926', roughness: 0.65, metalness: 0.7 }),
    creamWall: std({ color: '#EFE4CD', roughness: 0.9 }),
    tealPaint: std({ color: '#1E5C62', roughness: 0.78 }),
    burgundyPaint: std({ color: '#8E2C52', roughness: 0.8 }),
    whitePlate: std({ color: '#FAF7F0', roughness: 0.28 }),
    fishSkin: std({ color: '#5A4633', roughness: 0.55, metalness: 0.15 }),
    fishBelly: std({ color: '#8A7658', roughness: 0.6 }),
    riceAttieke: std({ color: '#E9CE72', roughness: 0.95 }),
    lettuce: std({ color: '#5DA83E', roughness: 0.85 }),
    tomato: std({ color: '#CE3324', roughness: 0.65 }),
    beet: std({ color: '#8A1E3E', roughness: 0.8 }),
    limeRind: std({ color: '#4D8F27', roughness: 0.7 }),
    limeFlesh: std({ color: '#DCE895', roughness: 0.55 }),
    sauceOrange: std({ color: '#D9571E', roughness: 0.4 }),
    sauceGreen: std({ color: '#436B23', roughness: 0.5 }),
    pottery: std({ color: '#BA6A3E', roughness: 0.85 }),
    soil: std({ color: '#3A2B20', roughness: 1 }),
    leafA: std({ color: '#2F7336', roughness: 0.82, side: THREE.DoubleSide }),
    leafB: std({ color: '#468C3E', roughness: 0.82, side: THREE.DoubleSide }),
    leafC: std({ color: '#1F572B', roughness: 0.85, side: THREE.DoubleSide }),
    palmTrunk: std({ map: textures.bark, roughness: 0.95, color: '#BDAE94' }),
    flowerRed: std({ color: '#D4364B', roughness: 0.75 }),
    foam: std({ color: '#FBF7EE', roughness: 0.55 }),
    strawYellow: std({ color: '#F0CE2E', roughness: 0.5 }),
    mint: std({ color: '#3E9B43', roughness: 0.65, side: THREE.DoubleSide }),
    liquidRed: std({
      color: '#E63547',
      emissive: new THREE.Color('#9B1425'),
      emissiveIntensity: 0.25,
      roughness: 0.22,
    }),
    liquidGreen: std({
      color: '#C5DF83',
      emissive: new THREE.Color('#5F842A'),
      emissiveIntensity: 0.2,
      roughness: 0.25,
    }),
    glassClear: std({
      color: '#EEF6F5',
      transparent: true,
      opacity: 0.3,
      roughness: 0.08,
      metalness: 0.15,
      depthWrite: false,
    }),
    bottleGlass: std({ color: '#FFFFFF', roughness: 0.18, metalness: 0.1 }),
    screenWhite: std({ color: '#F4EFE4', roughness: 0.5, emissive: new THREE.Color('#FFE3B0'), emissiveIntensity: 0.15 }),
    barrelSide: std({ map: textures.barrel, roughness: 0.65, metalness: 0.25 }),
  };

  // Matériaux lumineux pilotés par l'ambiance (jour -> nuit)
  m.bulbGlow = std({
    color: '#FFF2CC',
    emissive: new THREE.Color('#FFB84D'),
    emissiveIntensity: 2.2,
    roughness: 0.3,
  });
  m.lanternRed = std({
    color: '#D62D22',
    emissive: new THREE.Color('#FF3D18'),
    emissiveIntensity: 0.45,
    roughness: 0.6,
  });
  m.barShelfGlow = std({
    color: '#F4C67A',
    emissive: new THREE.Color('#FFB54A'),
    emissiveIntensity: 1.8,
    roughness: 0.6,
  });
  m.barBottlePanel = std({
    color: '#B97A35',
    emissive: new THREE.Color('#FF9D3B'),
    emissiveIntensity: 0.7,
    roughness: 0.6,
  });
  m.emberGlow = new THREE.MeshBasicMaterial({
    map: textures.embers,
    color: '#FFAA55',
  });
  m.signFace = new THREE.MeshStandardMaterial({
    map: textures.signFace,
    roughness: 0.55,
    emissive: new THREE.Color('#FFF1D2'),
    emissiveMap: textures.signFace,
    emissiveIntensity: 0.08,
  });
  m.chalkMenu = std({ map: textures.menuBoard, roughness: 0.9 });

  return m;
}
