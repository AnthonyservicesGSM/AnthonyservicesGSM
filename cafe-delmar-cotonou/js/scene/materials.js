import * as THREE from '../vendor/three.module.min.js';

/** Horloge commune du léger balancement des feuillages (partagé par toutes les matières feuilles). */
export const windUniform = { uTime: { value: 0 } };

export function cloneTexture(tex, rx = 1, ry = 1) {
  const t = tex.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

/** Injection GLSL minime : balancement doux proportionnel à uv.y² (0 à la base, max au sommet). */
function addWindSway(mat, amplitude = 0.065) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform.uTime;
    shader.uniforms.uWindAmp = { value: amplitude };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;\nuniform float uWindAmp;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          float w = uv.y * uv.y * uWindAmp;
          float ph = position.x * 0.42 + position.z * 0.37;
          transformed.x += (sin(uWindTime * 1.05 + ph) * 0.65 + sin(uWindTime * 2.1 + ph * 1.7) * 0.25) * w;
          transformed.z += cos(uWindTime * 0.88 + ph * 1.23) * 0.55 * w;
          transformed.y += sin(uWindTime * 1.4 + ph) * 0.22 * w;
        }
      `);
  };
  mat.customProgramCacheKey = () => 'delmar-wind-v1';
}

export function createMaterials(textures) {
  const std = (opts) => new THREE.MeshStandardMaterial(opts);

  const muralTex = cloneTexture(textures.mural, 1, 1);
  const foliageMat = (map, { roughness = 0.68, alphaTest = 0.46, emissiveHex = '#1E3C12', emissiveI = 0.28 } = {}) => {
    const m = std({
      map,
      alphaTest,
      transparent: false,
      side: THREE.DoubleSide,
      roughness,
      metalness: 0,
      color: '#FFFFFF',
      emissive: new THREE.Color(emissiveHex),
      emissiveIntensity: emissiveI,
      envMapIntensity: 0.45,
      shadowSide: THREE.DoubleSide,
    });
    addWindSway(m, 0.075);
    return m;
  };

  const m = {
    thatch: std({
      map: textures.thatch,
      normalMap: textures.thatchNormal,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughness: 0.94,
      metalness: 0,
      color: '#FFF3DC',
      side: THREE.FrontSide,
      envMapIntensity: 0.25,
    }),
    thatchDark: std({
      map: textures.thatch,
      normalMap: textures.thatchNormal,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughness: 0.97,
      metalness: 0,
      color: '#EBD2A8',
      side: THREE.FrontSide,
      envMapIntensity: 0.2,
    }),
    thatchUnder: std({
      map: cloneTexture(textures.thatchUnder, 1, 1),
      normalMap: cloneTexture(textures.thatchUnderNormal, 1, 1),
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.92,
      color: '#F8E9CE',
      side: THREE.FrontSide,
      emissive: new THREE.Color('#7C5B36'),
      emissiveIntensity: 0.3,
      envMapIntensity: 0.2,
    }),
    thatchFringe: std({
      map: textures.thatchFringe,
      alphaTest: 0.42,
      transparent: false,
      side: THREE.DoubleSide,
      roughness: 0.96,
      color: '#F3DCAF',
      envMapIntensity: 0.2,
    }),

    wood: std({
      map: textures.wood,
      normalMap: textures.woodNormal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.62,
      color: '#E4C7A5',
      envMapIntensity: 0.5,
    }),
    woodLight: std({
      map: textures.woodLight,
      normalMap: textures.woodLightNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.56,
      color: '#F2DDC2',
      envMapIntensity: 0.55,
    }),
    woodDark: std({
      map: textures.woodDark,
      normalMap: textures.woodDarkNormal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.7,
      color: '#D6B48F',
      envMapIntensity: 0.45,
    }),
    woodBeam: std({
      map: cloneTexture(textures.woodDark, 4, 1),
      normalMap: cloneTexture(textures.woodDarkNormal, 4, 1),
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.72,
      color: '#C9A47E',
      envMapIntensity: 0.4,
    }),
    slabTop: std({
      map: textures.woodSlabTop,
      normalMap: textures.woodSlabNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.42,
      metalness: 0.02,
      color: '#CE9E6C',
      envMapIntensity: 0.3,
    }),
    bark: std({
      map: textures.bark,
      normalMap: textures.barkNormal,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: 0.95,
      color: '#C8B49C',
      envMapIntensity: 0.2,
    }),
    palmTrunk: std({
      map: cloneTexture(textures.bark, 1.5, 3),
      normalMap: cloneTexture(textures.barkNormal, 1.5, 3),
      normalScale: new THREE.Vector2(1.5, 1.5),
      roughness: 0.92,
      color: '#CBBBA4',
      envMapIntensity: 0.25,
    }),

    bamboo: std({
      map: textures.bambooPole,
      normalMap: textures.bambooNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.48,
      color: '#F2E2BE',
      envMapIntensity: 0.55,
    }),
    bambooBrown: std({
      map: textures.bambooBrown,
      normalMap: textures.bambooBrownNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.58,
      color: '#E8D2AC',
      envMapIntensity: 0.45,
    }),
    bambooSlats: std({
      map: cloneTexture(textures.bambooSlats, 1, 1),
      normalMap: cloneTexture(textures.bambooSlatsNormal, 1, 1),
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughness: 0.72,
      color: '#EBD8B8',
      envMapIntensity: 0.35,
    }),
    rope: std({ color: '#4E371D', roughness: 0.96, metalness: 0 }),

    mural: std({ map: muralTex, roughness: 0.93, color: '#FFFFFF', envMapIntensity: 0.14, emissiveMap: muralTex, emissive: new THREE.Color('#D8ECA4'), emissiveIntensity: 0.03 }),
    limeWall: std({ color: '#D3E385', roughness: 0.9, envMapIntensity: 0.25 }),
    slate: std({
      map: textures.slate,
      normalMap: textures.slateNormal,
      roughness: 0.5,
      color: '#FFFFFF',
      envMapIntensity: 0.45,
    }),
    slateFloor: std({
      map: cloneTexture(textures.slate, 10, 29),
      normalMap: cloneTexture(textures.slateNormal, 10, 29),
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.56,
      metalness: 0.02,
      color: '#E4E0DA',
      envMapIntensity: 0.22,
    }),
    slatePath: std({
      map: cloneTexture(textures.slate, 4, 10),
      normalMap: cloneTexture(textures.slateNormal, 4, 10),
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.6,
      color: '#F2EDE6',
      envMapIntensity: 0.5,
    }),
    sand: std({
      map: textures.sand,
      normalMap: textures.sandNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.96,
      color: '#F0E1C9',
      envMapIntensity: 0.25,
    }),
    stoneBorder: std({
      map: textures.stone,
      normalMap: textures.stoneNormal,
      roughness: 0.88,
      color: '#BDB6AA',
      envMapIntensity: 0.3,
    }),
    pathStone: std({
      map: cloneTexture(textures.stone, 1, 1),
      normalMap: cloneTexture(textures.stoneNormal, 1, 1),
      roughness: 0.88,
      color: '#CFC1A8',
      envMapIntensity: 0.25,
    }),
    barCounterTop: std({
      map: cloneTexture(textures.wood, 1, 1),
      normalMap: cloneTexture(textures.woodNormal, 1, 1),
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.54,
      color: '#C89862',
      envMapIntensity: 0.3,
    }),
    mortar: std({ color: '#8C8274', roughness: 0.98, envMapIntensity: 0.2 }),
    brick: std({
      map: textures.brick,
      normalMap: textures.brickNormal,
      roughness: 0.88,
      color: '#E5B096',
      envMapIntensity: 0.25,
    }),
    brickB: std({
      map: textures.brick,
      normalMap: textures.brickNormal,
      roughness: 0.9,
      color: '#C98768',
      envMapIntensity: 0.25,
    }),
    charcoal: std({ color: '#221C18', roughness: 0.92, envMapIntensity: 0.2 }),

    rattan: std({
      map: textures.rattan,
      normalMap: textures.rattanNormal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.74,
      side: THREE.DoubleSide,
      emissive: new THREE.Color('#ff9b30'),
      emissiveIntensity: 0.12,
      color: '#F4D6A4',
      envMapIntensity: 0.4,
    }),
    redFabric: std({
      map: cloneTexture(textures.fabric, 2, 2),
      normalMap: cloneTexture(textures.fabricNormal, 2, 2),
      normalScale: new THREE.Vector2(0.4, 0.4),
      color: '#FFFFFF',
      roughness: 0.86,
      envMapIntensity: 0.3,
    }),
    redFabricDark: std({
      map: cloneTexture(textures.fabric, 2, 2),
      color: '#D9C2C4',
      roughness: 0.9,
      envMapIntensity: 0.25,
    }),
    terracotta: std({ color: '#A66D5E', roughness: 0.46, metalness: 0.02, side: THREE.DoubleSide, envMapIntensity: 0.65 }),
    terracottaLight: std({ color: '#B98270', roughness: 0.46, metalness: 0.02, side: THREE.DoubleSide, envMapIntensity: 0.65 }),
    metalBlack: std({ color: '#222426', roughness: 0.5, metalness: 0.55, envMapIntensity: 0.85 }),
    metalChrome: std({ color: '#E6ECEE', roughness: 0.18, metalness: 0.95, envMapIntensity: 1.25 }),
    metalGrill: std({ color: '#35312D', roughness: 0.62, metalness: 0.68, envMapIntensity: 0.7 }),
    creamWall: std({ color: '#EFE6D4', roughness: 0.88, envMapIntensity: 0.35 }),
    tealPaint: std({ color: '#1E5C62', roughness: 0.65, envMapIntensity: 0.45 }),
    burgundyPaint: std({ color: '#8E2C52', roughness: 0.68, envMapIntensity: 0.4 }),

    whitePlate: std({ color: '#FBF8F2', roughness: 0.22, metalness: 0.0, envMapIntensity: 0.85 }),
    fishSkin: std({ map: textures.fishGrill, color: '#FFFFFF', roughness: 0.52, metalness: 0.04, envMapIntensity: 0.45 }),
    fishBelly: std({ color: '#D6B98E', roughness: 0.52, envMapIntensity: 0.45 }),
    riceAttieke: std({ color: '#F4E5A2', roughness: 0.88, envMapIntensity: 0.35 }),
    lettuce: std({ color: '#68B447', roughness: 0.68, side: THREE.DoubleSide, envMapIntensity: 0.4 }),
    tomato: std({ color: '#D63A28', roughness: 0.38, envMapIntensity: 0.6 }),
    beet: std({ color: '#8E2242', roughness: 0.45, envMapIntensity: 0.5 }),
    limeRind: std({ color: '#5A9C2E', roughness: 0.58, envMapIntensity: 0.45 }),
    limeFlesh: std({ color: '#EAF4AA', roughness: 0.35, envMapIntensity: 0.6 }),
    sauceOrange: std({ color: '#E84E14', roughness: 0.24, envMapIntensity: 0.8 }),
    sauceGreen: std({ color: '#3E7A26', roughness: 0.28, envMapIntensity: 0.7 }),
    aloco: std({ color: '#E89B30', roughness: 0.5, envMapIntensity: 0.45 }),
    pottery: std({ color: '#B4693C', roughness: 0.78, envMapIntensity: 0.35 }),
    soil: std({ color: '#3B2B1E', roughness: 1, envMapIntensity: 0.1 }),

    leafA: foliageMat(textures.leafClusterTex, { alphaTest: 0.5 }),
    leafB: foliageMat(textures.leafClusterTex, { alphaTest: 0.5 }),
    leafC: foliageMat(textures.leafClusterTex, { alphaTest: 0.5 }),
    palmLeaf: foliageMat(textures.palmFrondTex, { roughness: 0.62, alphaTest: 0.42, emissiveHex: '#284F16', emissiveI: 0.16 }),
    palmLeafDry: foliageMat(textures.palmFrondTex, { roughness: 0.78, alphaTest: 0.42, emissiveHex: '#3A3410', emissiveI: 0.15 }),
    fernLeaf: foliageMat(textures.fernFrondTex, { roughness: 0.6, alphaTest: 0.42, emissiveHex: '#24501A', emissiveI: 0.16 }),
    foliageBush: foliageMat(textures.leafClusterTex, { roughness: 0.68, alphaTest: 0.48, emissiveHex: '#1E4314', emissiveI: 0.1 }),
    bambooFoliage: foliageMat(textures.bambooSprayTex, { roughness: 0.66, alphaTest: 0.44, emissiveHex: '#1E4216', emissiveI: 0.12 }),

    flowerRed: std({ color: '#DF3B45', roughness: 0.5, side: THREE.DoubleSide, envMapIntensity: 0.5 }),
    flowerPink: std({ color: '#E96C8C', roughness: 0.52, side: THREE.DoubleSide, envMapIntensity: 0.5 }),
    flowerCenter: std({ color: '#F6C934', roughness: 0.6, emissive: new THREE.Color('#6B4200'), emissiveIntensity: 0.12 }),

    foam: std({ color: '#FCF8F0', roughness: 0.48, envMapIntensity: 0.6 }),
    strawYellow: std({ color: '#F5CF2E', roughness: 0.42, envMapIntensity: 0.5 }),
    mint: std({ color: '#46A54B', roughness: 0.55, side: THREE.DoubleSide, envMapIntensity: 0.4 }),
    liquidRed: std({
      color: '#DF3F3B',
      emissive: new THREE.Color('#5C0D0D'),
      emissiveIntensity: 0.18,
      roughness: 0.26,
      envMapIntensity: 0.45,
    }),
    liquidGreen: std({
      color: '#C6DC84',
      emissive: new THREE.Color('#3E5220'),
      emissiveIntensity: 0.12,
      roughness: 0.28,
      envMapIntensity: 0.45,
    }),
    glassClear: std({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.2,
      roughness: 0.05,
      metalness: 0.05,
      depthWrite: false,
      side: THREE.FrontSide,
      envMapIntensity: 0.9,
    }),
    bottleGlass: std({ color: '#FFFFFF', roughness: 0.16, metalness: 0.2, envMapIntensity: 1.1 }),
    screenWhite: std({ color: '#F4EFE4', roughness: 0.6, emissive: new THREE.Color('#FFE3B0'), emissiveIntensity: 0.15 }),
    barrelSide: std({ map: textures.barrel, roughness: 0.52, metalness: 0.35, envMapIntensity: 0.75 }),
  };

  m.bulbGlow = std({
    color: '#FFF2CC',
    emissive: new THREE.Color('#FFBF5A'),
    emissiveIntensity: 2.0,
    roughness: 0.3,
  });
  m.bamboo.userData.bambooVScale = 0.24;
  m.bambooBrown.userData.bambooVScale = 0.24;
  m.bulbGlow.userData.noCastShadow = true;

  m.lanternRed = std({
    color: '#D62D22',
    emissive: new THREE.Color('#FF3D18'),
    emissiveIntensity: 0.45,
    roughness: 0.6,
  });

  m.lanternRib = std({
    map: textures.lanternTex,
    normalMap: textures.lanternNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    emissiveMap: textures.lanternTex,
    emissive: new THREE.Color('#FF8A2A'),
    emissiveIntensity: 0.45,
    roughness: 0.64,
    color: '#FFD9C4',
    envMapIntensity: 0.45,
  });

  m.barShelfGlow = std({
    color: '#D9A254',
    emissive: new THREE.Color('#FFAA3C'),
    emissiveIntensity: 0.75,
    roughness: 0.6,
  });
  m.barNiche = std({
    map: textures.barNiche,
    emissiveMap: textures.barNiche,
    emissive: new THREE.Color('#FFCB78'),
    emissiveIntensity: 0.55,
    roughness: 0.78,
    color: '#FFF4E2',
  });
  m.barNiche.userData.noCastShadow = true;
  m.cityBlock = std({
    map: textures.cityBlock,
    color: '#E8E6E0',
    roughness: 0.95,
    envMapIntensity: 0.12,
  });
  m.barShelfGlow.userData.noCastShadow = true;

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
    roughness: 0.4,
    metalness: 0.05,
    envMapIntensity: 0.65,
    emissive: new THREE.Color('#D8ECF2'),
    emissiveMap: textures.signFace,
    emissiveIntensity: 0.06,
  });

  m.chalkMenu = std({ map: textures.menuBoard, roughness: 0.88, color: '#FFFFFF' });

  // Autres matières sans projection d'ombre (économie shadow pass)
  m.thatchFringe.userData.noCastShadow = true;
  m.glassClear.userData.noCastShadow = true;
  m.whitePlate.userData.noCastShadow = true;

  // Ombres douces de contact posées au sol sous meubles et jardinières (matière Basic non éclairée)
  m.aoShadow = new THREE.MeshBasicMaterial({
    map: textures.shadowAO,
    color: '#000000',
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    toneMapped: false,
  });
  m.aoShadow.userData.noCastShadow = true;
  m.aoShadow.userData.noReceiveShadow = true;

  // Nappes de lumière chaude projetées par les suspensions sur le sol le soir
  m.warmPool = new THREE.MeshBasicMaterial({
    map: textures.warmPool,
    color: '#FFBE66',
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.35,
    toneMapped: false,
  });
  m.warmPool.userData.noCastShadow = true;
  m.warmPool.userData.noReceiveShadow = true;

  m.lanternRib.userData.noCastShadow = true;
  // Regroupement global des petites pièces de table/assortiments (évite de multiplier les lots par bande Z)
  [
    'glassClear', 'warmPool', 'aoShadow', 'whitePlate', 'fishSkin', 'fishBelly',
    'riceAttieke', 'lettuce', 'tomato', 'beet', 'limeRind', 'limeFlesh',
    'sauceOrange', 'sauceGreen', 'aloco', 'foam', 'strawYellow', 'mint',
    'liquidRed', 'liquidGreen', 'flowerRed', 'flowerPink', 'flowerCenter',
  ].forEach((k) => { if (m[k]) m[k].userData.batchGlobal = true; });

  return m;
}
