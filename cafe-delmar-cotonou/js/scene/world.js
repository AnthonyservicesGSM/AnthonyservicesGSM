import * as THREE from '../vendor/three.module.min.js';
import { createTextureSet } from './textures.js';
import { createMaterials, windUniform } from './materials.js';
import { Batcher } from './batcher.js';
import { buildArchitecture, buildSalonBambou, populateRoundTables, addClaireVoieBox } from './architecture.js';
import { addLiveEdgeTable } from './furniture.js';
import { getRoundedBox } from './geoHelpers.js';
import {
  buildEntranceAndGarden, buildBar, buildGrillTerrace, buildCourtyard,
} from './venues.js';
import { HOTSPOT_DEFS, CHAPTER_KEYFRAMES } from '../camera/keyframes.js';
import { GALLERY_ITEMS } from '../data/menu.js';

const SKY_VERT = `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAG = `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uBottom;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform float uStarAlpha;
uniform float uTime;
uniform float uSunGlow;
varying vec3 vDir;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.55));
  col = mix(col, uBottom, smoothstep(0.02, -0.32, h));

  vec3 sd = normalize(uSunDir);
  float s = max(dot(d, sd), 0.0);
  col += uSunColor * (pow(s, 40.0) * 0.4 * uSunGlow + smoothstep(0.9982, 0.9994, s) * 1.5 * uSunGlow);

  // Nuages tropicaux doux bas sur l'horizon en journée (procédural très léger)
  float cloudBand = smoothstep(0.06, 0.22, h) * (1.0 - smoothstep(0.38, 0.68, h)) * (1.0 - uStarAlpha);
  float cnoise = sin(d.x * 9.0 + uTime * 0.008) * sin(d.z * 11.0 - 1.4) * 0.5 + 0.5;
  col = mix(col, mix(col, vec3(0.97, 0.98, 1.0), 0.5 * uSunGlow), cloudBand * smoothstep(0.62, 0.95, cnoise) * 0.55);

  if (uStarAlpha > 0.01 && h > 0.04) {
    vec3 sp = d * 290.0;
    vec3 cell = floor(sp);
    float r = hash(cell);
    if (r > 0.99) {
      vec3 center = cell + 0.5 + (vec3(hash(cell + 1.0), hash(cell + 2.0), hash(cell + 3.0)) - 0.5) * 0.45;
      float dist = length(sp - center);
      float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + r * 210.0);
      float star = smoothstep(0.34, 0.04, dist) * twinkle;
      col += vec3(0.95, 0.97, 1.0) * star * uStarAlpha * smoothstep(0.04, 0.25, h);
    }
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

/** Palettes d'ambiance : fin d'après-midi ensoleillée -> heure dorée -> crépuscule -> nuit tropicale. */
const MOOD_STOPS = [
  {
    m: 0.0,
    top: '#3E9FDC', horizon: '#CFEAF0', bottom: '#A8B294',
    sunCol: '#FFF4DC', sunDir: [0.42, 0.72, 0.55], sunInt: 3.0, sunGlow: 0.55,
    hemiSky: '#EAF6FF', hemiGround: '#9C7C54', hemiInt: 1.42,
    fog: '#CFE9E4', bulbEm: 0.4, lantEm: 0.4, rattanEm: 0.06, barEm: 0.6, nicheEm: 0.22,
    lampHalo: 0.05, lantHalo: 0.08, bulbHalo: 0.03, stars: 0, nightMix: 0.0, envInt: 0.62,
  },
  {
    m: 0.4,
    top: '#3E7DC0', horizon: '#F3CFA0', bottom: '#8E7A5C',
    sunCol: '#FFD79E', sunDir: [0.74, 0.52, 0.4], sunInt: 2.55, sunGlow: 0.8,
    hemiSky: '#FFEEDD', hemiGround: '#8C6A44', hemiInt: 1.22,
    fog: '#E4CCA8', bulbEm: 1.3, lantEm: 0.8, rattanEm: 0.26, barEm: 1.2, nicheEm: 0.46,
    lampHalo: 0.24, lantHalo: 0.26, bulbHalo: 0.14, stars: 0, nightMix: 0.22, envInt: 0.55,
  },
  {
    m: 0.68,
    top: '#315C96', horizon: '#F2A47E', bottom: '#5E4B3E',
    sunCol: '#FFB274', sunDir: [0.78, 0.32, -0.1], sunInt: 1.5, sunGlow: 0.85,
    hemiSky: '#C6B8C8', hemiGround: '#644836', hemiInt: 1.05,
    fog: '#9B8690', bulbEm: 2.4, lantEm: 1.5, rattanEm: 0.48, barEm: 1.7, nicheEm: 0.68,
    lampHalo: 0.54, lantHalo: 0.52, bulbHalo: 0.44, stars: 0.2, nightMix: 0.6, envInt: 0.42,
  },
  {
    m: 1.0,
    top: '#2A4868', horizon: '#5E778E', bottom: '#3B4B58',
    sunCol: '#FFD2A0', sunDir: [-0.28, 0.78, -0.52], sunInt: 1.15, sunGlow: 0.12,
    hemiSky: '#B8C4E0', hemiGround: '#A87648', hemiInt: 1.4,
    fog: '#4B6175', bulbEm: 3.4, lantEm: 2.6, rattanEm: 1.0, barEm: 2.3, nicheEm: 0.95,
    lampHalo: 0.8, lantHalo: 0.78, bulbHalo: 0.7, stars: 0.55, nightMix: 1.0, envInt: 0.42,
  },
];

MOOD_STOPS.forEach((s) => {
  s._top = new THREE.Color(s.top);
  s._horizon = new THREE.Color(s.horizon);
  s._bottom = new THREE.Color(s.bottom);
  s._sunCol = new THREE.Color(s.sunCol);
  s._hemiSky = new THREE.Color(s.hemiSky);
  s._hemiGround = new THREE.Color(s.hemiGround);
  s._fog = new THREE.Color(s.fog);
});

function lerp(a, b, t) { return a + (b - a) * t; }

function makeHaloPoints(positions, size, color, texture) {
  if (!positions || !positions.length) return null;
  const arr = new Float32Array(positions.length * 3);
  positions.forEach((p, i) => { arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z; });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const mat = new THREE.PointsMaterial({
    map: texture, color, size,
    transparent: true, opacity: 0.4,
    blending: THREE.AdditiveBlending,
    depthWrite: false, sizeAttenuation: true,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return pts;
}

/**
 * Environnement PBR (reflets naturels sur verres, chrome de la machine à café, bouteilles, laque bois)
 * généré une fois via PMREM à partir d'une petite scène ciel + chaleur des suspensions.
 */
function buildEnvironment(renderer, scene) {
  if (!renderer || !renderer.isWebGLRenderer) return null;
  try {
    const envScene = new THREE.Scene();
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {},
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vP; void main(){
        float h = normalize(vP).y;
        vec3 sky = mix(vec3(0.92, 0.83, 0.68), vec3(0.48, 0.72, 0.92), clamp(h, 0.0, 1.0));
        vec3 ground = vec3(0.24, 0.17, 0.1);
        vec3 c = h >= 0.0 ? sky : mix(vec3(0.82, 0.68, 0.48), ground, clamp(-h*2.5, 0.0, 1.0));
        gl_FragColor = vec4(c, 1.0);
      }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), skyMat);
    envScene.add(dome);
    // Panneaux de lumière chaude latéraux pour les reflets métalliques et vitrines
    const warmMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFB45C').multiplyScalar(2.2), side: THREE.DoubleSide });
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(18, 5), warmMat);
    p1.position.set(-22, 6, -8);
    p1.lookAt(0, 3, 0);
    envScene.add(p1);
    const p2 = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), warmMat);
    p2.position.set(20, 8, 10);
    p2.lookAt(0, 3, 0);
    envScene.add(p2);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const rt = pmrem.fromScene(envScene, 0.04, 0.5, 90);
    pmrem.dispose();
    dome.geometry.dispose();
    skyMat.dispose();
    p1.geometry.dispose(); p2.geometry.dispose();
    warmMat.dispose();
    scene.environment = rt.texture;
    scene.environmentIntensity = 0.6;
    return rt;
  } catch (_) {
    return null;
  }
}

/** Plan photo contenu exact (ratio d'origine conservé, 0 recadrage) ; châssis bois & passe-partout batchés séparément. */
let frameUnitGeo = null;
function getFrameUnitGeo() {
  if (!frameUnitGeo) frameUnitGeo = new THREE.PlaneGeometry(1, 1);
  return frameUnitGeo;
}

function createPhotoPlane(m, texture, photoIndex, maxPhotoW = 1.12, maxPhotoH = 1.32) {
  const photoMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.55,
    metalness: 0,
    emissive: new THREE.Color('#FFF4DE'),
    emissiveIntensity: 0.07,
  });
  const plane = new THREE.Mesh(getFrameUnitGeo(), photoMat);
  plane.userData.photoIndex = photoIndex;
  plane.userData.isPhotoFrame = true;

  const applyImageRatio = (img) => {
    const w = img?.naturalWidth || img?.width || 390;
    const h = img?.naturalHeight || img?.height || 278;
    if (!w || !h) return;
    const ratio = w / h;
    let pw = maxPhotoW;
    let ph = pw / ratio;
    if (ph > maxPhotoH) {
      ph = maxPhotoH;
      pw = ph * ratio;
    }
    plane.scale.set(pw, ph, 1);
  };
  applyImageRatio(texture?.image);

  if (texture) {
    photoMat.map = texture;
    photoMat.emissiveMap = texture;
    photoMat.emissiveIntensity = 0.08;
    photoMat.needsUpdate = true;
  }
  return { plane, photoMat, applyImageRatio };
}

export function createDelmarWorld({
  scene, photoTextures = [], prebuiltTextures = null, prebuiltMaterials = null, renderer = null,
} = {}) {
  const textures = prebuiltTextures || createTextureSet();
  const m = prebuiltMaterials || createMaterials(textures);

  const sceneRoot = new THREE.Group();
  sceneRoot.name = 'Cafe-Delmar-Cotonou-3D';
  scene.add(sceneRoot);

  const fx = {
    sceneRoot,
    lampPoints: [],
    lanternPoints: [],
    bulbPoints: [],
    clickablePhotos: [],
    logoSignMesh: null,
    discoBall: null,
    barLight: null,
    fireLight: null,
    projectionMat: null,
  };

  const b = new Batcher({ chunkSize: 32 });

  // 1. Pavillon sous chaume, pignons bambou, banquettes rouges, fresques bambou
  buildArchitecture(sceneRoot, b, m, textures, fx);
  populateRoundTables(b, m, addLiveEdgeTable);
  buildSalonBambou(b, m, fx);

  // 2. Enseigne bleu ciel officielle, végétation tropicale, bambous, fougères, clôtures
  buildEntranceAndGarden(b, m, fx, textures);

  // 3. Bar en bambou, niches ambrées, bouteilles, cocktails signature, boule à facettes
  buildBar(b, m, fx, sceneRoot);

  // 4. Abri des grillades : maçonnerie brique, feu de bois GPU, poissons en cuisson et assiettes garnies
  buildGrillTerrace(b, m, fx, textures);

  // 5. Cour des paillotes, fûts, guirlandes, écran de soirée
  buildCourtyard(b, m, fx);

  // Mur léger en clair-voie de bambou côté colonnade droite avec cadres de vraies photos (plus clair-voie que mur plein)
  addClaireVoieBox(b, m, 0.07, 2.5, 15.5, 8.52, 1.25, 5.4);
  b.box(m.woodDark, 0.11, 0.09, 15.6, 8.52, 2.53, 5.4);
  b.box(m.woodDark, 0.1, 0.12, 15.6, 8.52, 0.06, 5.4);

  /* ================================================================= */
  /* CADRES PHOTOS RÉELS : châssis + chevalets fusionnés dans le batcher  */
  /* (0 draw call supplémentaire !), seules les 6 photos forment des plans*/
  /* ================================================================= */
  const frameSpecs = [];
  const addFrameBatchPart = (photoIndex, _parentMat4, { mw = 1.32, mh = 1.5, maxW = 1.12, maxH = 1.3 } = {}) => {
    b.box(m.woodDark, mw + 0.12, mh + 0.12, 0.07, 0, 0, 0);
    b.box(m.creamWall, mw, mh, 0.006, 0, 0, 0.036);
    // Matrice du plan photo : dans le repère parent (déjà transformé en monde ci-dessous via frameSpecs)
    frameSpecs.push({ photoIndex, maxW, maxH, localMat: new THREE.Matrix4().makeTranslation(0, 0, 0.043) });
  };

  const tmpMatrix4 = new THREE.Matrix4();
  const eulerTmp = new THREE.Euler(0, 0, 0, 'YXZ');
  const composeMat = (x, y, z, ry, rx = 0) => new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(eulerTmp.set(rx, ry, 0, 'YXZ')),
    new THREE.Vector3(1, 1, 1)
  );

  // Intérieur clair-voie à x = 8.52 (face intérieure vers -X)
  for (const [photoIndex, fz] of [[1, 12.2], [2, 7.8], [0, 2.8], [6, -1.2]]) {
    const fm = composeMat(8.448, 1.85, fz, -Math.PI / 2);
    b.scope(8.448, 1.85, fz, { ry: -Math.PI / 2 }, () => addFrameBatchPart(photoIndex, fm));
  }

  // Deux chevalets bois (tiges + planchette + châssis dans le même batcher)
  const addEaselBatch = (photoIndex, x, z, ry) => {
    b.scope(x, -0.012, z, { ry }, () => {
      for (const [lx, lz, rz, rx] of [[-0.56, 0.06, -0.1, -0.05], [0.56, 0.06, 0.1, -0.05], [0, -0.44, 0, -0.24]]) {
        b.cylinder(m.woodDark, 0.034, 0.04, 2.15, lx, 0.95, lz, { rx, rz }, 6);
      }
      b.box(m.wood, 1.62, 0.06, 0.18, 0, 0.76, 0.1);
      b.scope(0, 1.62, 0.14, { rx: -0.1 }, () => {
        addFrameBatchPart(photoIndex, null, { maxW: 1.28, maxH: 1.38, mw: 1.46, mh: 1.58 });
      });
    });
    // Recalculer la matrice monde exacte de ce cadre (position + rotation YXZ imbriquées)
    const holderM = composeMat(x, -0.012, z, ry);
    const localFrame = new THREE.Matrix4().compose(
      new THREE.Vector3(0, 1.62, 0.14),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, 0, 0)),
      new THREE.Vector3(1, 1, 1)
    );
    const spec = frameSpecs[frameSpecs.length - 1];
    spec.worldMat = holderM.multiply(localFrame);
  };
  if (fx.logoSignMesh) fx.logoSignMesh.traverse((o) => { if (o.material === m.signFace) o.userData.photoIndex = 7; });
  addEaselBatch(7, -5.65, 22.2, 0.34);   // Logo officiel (photo index 7)
  addEaselBatch(10, 7.75, 22.6, -0.38);  // Paillotes & palmier (index 10)

  // Fusionner toute la géométrie statique (architecture + meubles + végétation + châssis de cadres !)
  const batchedMeshes = b.finalize(sceneRoot, { namePrefix: 'delmar-batch' });

  // Créer uniquement les 6 plans photo interactifs (clic non récursif -> lightbox contain)
  const frameDisposables = [];
  const planeMats = [
    composeMat(8.448, 1.85, 12.2, -Math.PI / 2),
    composeMat(8.448, 1.85, 7.8, -Math.PI / 2),
    composeMat(8.448, 1.85, 2.8, -Math.PI / 2),
    composeMat(8.448, 1.85, -1.2, -Math.PI / 2),
    frameSpecs[4].worldMat,
    frameSpecs[5].worldMat,
  ];
  frameSpecs.forEach((spec, idx) => {
    const tex = photoTextures[spec.photoIndex] || null;
    const pack = createPhotoPlane(m, tex, spec.photoIndex, spec.maxW, spec.maxH);
    const worldPlane = tmpMatrix4.multiplyMatrices(planeMats[idx], spec.localMat);
    worldPlane.decompose(pack.plane.position, pack.plane.quaternion, new THREE.Vector3());
    sceneRoot.add(pack.plane);
    fx.clickablePhotos.push(pack.plane);
    frameDisposables.push(pack.photoMat);

    if (!tex || !tex.image || !(tex.image.naturalWidth || tex.image.width)) {
      const item = GALLERY_ITEMS[spec.photoIndex];
      if (item && typeof Image !== 'undefined') {
        const img = new Image();
        img.onload = () => {
          const t = new THREE.Texture(img);
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = 4;
          t.needsUpdate = true;
          pack.photoMat.map = t;
          pack.photoMat.emissiveMap = t;
          pack.photoMat.needsUpdate = true;
          pack.applyImageRatio(img);
        };
        img.src = item.src;
      }
    }
  });

  /* ================================================================= */
  /* CIEL, BRUME ET ENVIRONNEMENT PBR                                   */
  /* ================================================================= */
  const skyUniforms = {
    uTop: { value: new THREE.Color('#4FA8E0') },
    uHorizon: { value: new THREE.Color('#CFEAE6') },
    uBottom: { value: new THREE.Color('#A59778') },
    uSunColor: { value: new THREE.Color('#FFF2DA') },
    uSunDir: { value: new THREE.Vector3(0.3, 0.6, 0.7) },
    uStarAlpha: { value: 0 },
    uTime: { value: 0 },
    uSunGlow: { value: 0.6 },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(210, 32, 20), skyMat);
  skyDome.renderOrder = -10;
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  if (!scene.fog) scene.fog = new THREE.Fog('#C6DFDF', 42, 165);
  else { scene.fog.near = 38; scene.fog.far = 165; }

  const envRT = buildEnvironment(renderer, scene);

  /* ================================================================= */
  /* LUMIÈRES : 1 Hémisphère + 1 Directionnelle (soleil) + 2 PointLights */
  /* ================================================================= */
  const hemiLight = new THREE.HemisphereLight('#E6F4FF', '#8F6F47', 1.35);
  sceneRoot.add(hemiLight);

  const isSmallScreen = typeof window !== 'undefined' && window.innerWidth < 900;
  const sunLight = new THREE.DirectionalLight('#FFF2DA', 3.0);
  sunLight.castShadow = true;
  const smSize = isSmallScreen ? 1024 : 2048;
  sunLight.shadow.mapSize.set(smSize, smSize);
  const sc = sunLight.shadow.camera;
  sc.left = -23; sc.right = 23; sc.top = 23; sc.bottom = -23;
  sc.near = 1; sc.far = 120;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.035;
  sunLight.shadow.radius = 2.2;
  sceneRoot.add(sunLight);
  sceneRoot.add(sunLight.target);

  // Halo bas de table du bar (1 PointLight pour le bar) et braise du grill (fx.fireLight créé dans venues.js)
  const barLight = new THREE.PointLight('#FFB868', 12, 14, 1.7);
  barLight.position.set(5.5, 2.65, -7.55);
  barLight.castShadow = false;
  sceneRoot.add(barLight);
  fx.barLight = barLight;

  // Halos lumineux doux (Points additifs, 1 draw call par famille)
  const lampHaloPts = makeHaloPoints(fx.lampPoints, 1.35, '#FFC46B', textures.glow);
  const lantHaloPts = makeHaloPoints(fx.lanternPoints, 1.2, '#FF6A2B', textures.glow);
  const bulbHaloPts = makeHaloPoints(fx.bulbPoints, 0.42, '#FFD27A', textures.glow);
  for (const h of [lampHaloPts, lantHaloPts, bulbHaloPts]) {
    if (h) sceneRoot.add(h);
  }

  // Vecteurs temporaires pour suivre la zone visible par la caméra dans la carte d'ombres (snapping anti-scintillement)
  const tmpFocus = new THREE.Vector3();
  const tmpLightRight = new THREE.Vector3();
  const tmpLightUp = new THREE.Vector3();
  const tmpTarget = new THREE.Vector3();
  const WORLD_UP = new THREE.Vector3(0, 1, 0);

  function updateShadowFrustum(focus, sunDir) {
    const half = 23;
    const texel = (half * 2) / smSize;
    tmpLightRight.crossVectors(WORLD_UP, sunDir).normalize();
    tmpLightUp.crossVectors(sunDir, tmpLightRight).normalize();
    let tx = focus.dot(tmpLightRight);
    let ty = focus.dot(tmpLightUp);
    tx = Math.round(tx / texel) * texel;
    ty = Math.round(ty / texel) * texel;
    const along = focus.dot(sunDir);
    tmpTarget.set(0, 0, 0)
      .addScaledVector(tmpLightRight, tx)
      .addScaledVector(tmpLightUp, ty)
      .addScaledVector(sunDir, along);
    sunLight.target.position.copy(tmpTarget);
    sunLight.position.copy(tmpTarget).addScaledVector(sunDir, 55);
    sunLight.target.updateMatrixWorld();
  }

  const hotspots = HOTSPOT_DEFS.map((h) => ({
    ...h,
    vector: new THREE.Vector3(h.position[0], h.position[1], h.position[2]),
  }));

  const state = { nightFactor: 0, mood: 0 };

  function updateFireAndEmbers(t, nMix, hPx) {
    const fs = fx.fireSystem;
    if (!fs) return;
    // Échelle en pixels physiques pour garder une hauteur de flamme et de fumée en mètres constants (tan(fov/2) ≈ 0.466)
    fs.flameMat.uniforms.uTime.value = t;
    fs.flameMat.uniforms.uSize.value = (1.08 * hPx) / 0.9326;
    fs.smokeMat.uniforms.uScale.value = hPx / 0.9326;
    fs.smokeMat.uniforms.uColor.value.setRGB(
      lerp(0.92, 0.62, nMix), lerp(0.9, 0.64, nMix), lerp(0.86, 0.68, nMix)
    );

    // Petites étincelles incandescentes qui s'élèvent
    const ePosAttr = fs.emberPts.geometry.attributes.position;
    for (let i = 0; i < fs.nE; i++) {
      const life = (t * (0.48 + (i % 5) * 0.07) + i * 0.137) % 1;
      const lx = ((i % 11) / 10 - 0.5) * 1.45 + Math.sin(t * 3.1 + i) * 0.14 * life;
      const lz = ((Math.floor(i / 11)) - 1.5) * 0.16 + Math.cos(t * 2.7 + i * 3) * 0.1 * life;
      const [wx, wz] = fs.toWorld(lx, lz);
      ePosAttr.setXYZ(i, wx - life * 0.35, 1.12 + life * 2.6, wz);
    }
    ePosAttr.needsUpdate = true;
    fs.emberPtsMat.opacity = 0.55 + 0.35 * nMix;

    // Fumée douce montant du brasero (fs.cx, fs.cz) et restant bien sous l'intrados de l'abri chaume
    const sPosAttr = fs.smokePts.geometry.attributes.position;
    const sSizeAttr = fs.smokePts.geometry.attributes.aSize;
    const sAlphaAttr = fs.smokePts.geometry.attributes.aAlpha;
    for (let i = 0; i < fs.nS; i++) {
      const prog = (t * 0.16 + i / fs.nS) % 1;
      const wob = Math.sin(prog * 5.2 + i * 1.7) * (0.08 + prog * 0.18);
      const wx = fs.cx - prog * 0.55 + wob;
      const wz = fs.cz - prog * 0.45 + Math.cos(prog * 4.0 + i) * 0.06;
      const y = 1.68 + prog * 1.5; // monte de 1,68 m à 3,18 m (plafond intrados ~4,9 m au-dessus !)
      sPosAttr.setXYZ(i, wx, y, wz);
      sSizeAttr.setX(i, 0.65 + prog * 1.35);
      sAlphaAttr.setX(i, Math.pow(Math.sin(prog * Math.PI), 1.2) * 0.34);
    }
    sPosAttr.needsUpdate = true;
    sSizeAttr.needsUpdate = true;
    sAlphaAttr.needsUpdate = true;
  }

  function update(dt, tSec, mood, cameraPosition, cameraFocus) {
    const moodValue = Math.max(0, Math.min(1, typeof mood === 'number' ? mood : 0));
    windUniform.uTime.value = tSec;

    // Trouver les deux stops adjacents dans MOOD_STOPS
    let i0 = 0;
    while (i0 < MOOD_STOPS.length - 2 && moodValue > MOOD_STOPS[i0 + 1].m) i0++;
    const s0 = MOOD_STOPS[i0];
    const s1 = MOOD_STOPS[i0 + 1];
    const t = Math.max(0, Math.min(1, (moodValue - s0.m) / (s1.m - s0.m)));
    const smoothT = t * t * (3 - 2 * t);

    skyUniforms.uTop.value.copy(s0._top).lerp(s1._top, smoothT);
    skyUniforms.uHorizon.value.copy(s0._horizon).lerp(s1._horizon, smoothT);
    skyUniforms.uBottom.value.copy(s0._bottom).lerp(s1._bottom, smoothT);
    skyUniforms.uSunColor.value.copy(s0._sunCol).lerp(s1._sunCol, smoothT);
    skyUniforms.uSunDir.value.set(
      lerp(s0.sunDir[0], s1.sunDir[0], t),
      lerp(s0.sunDir[1], s1.sunDir[1], t),
      lerp(s0.sunDir[2], s1.sunDir[2], t)
    ).normalize();
    skyUniforms.uStarAlpha.value = lerp(s0.stars, s1.stars, t);
    skyUniforms.uTime.value = tSec;
    skyUniforms.uSunGlow.value = lerp(s0.sunGlow, s1.sunGlow, t);

    if (cameraPosition) skyDome.position.copy(cameraPosition);

    hemiLight.color.copy(s0._hemiSky).lerp(s1._hemiSky, smoothT);
    hemiLight.groundColor.copy(s0._hemiGround).lerp(s1._hemiGround, smoothT);
    hemiLight.intensity = lerp(s0.hemiInt, s1.hemiInt, smoothT);

    sunLight.color.copy(s0._sunCol).lerp(s1._sunCol, smoothT);
    sunLight.intensity = lerp(s0.sunInt, s1.sunInt, smoothT);

    if (scene.environmentIntensity !== undefined) {
      scene.environmentIntensity = lerp(s0.envInt, s1.envInt, smoothT);
    }

    tmpFocus.copy(cameraFocus || new THREE.Vector3(0, 1, 0));
    updateShadowFrustum(tmpFocus, skyUniforms.uSunDir.value);

    if (scene.fog && scene.fog.isFog) {
      scene.fog.color.copy(s0._fog).lerp(s1._fog, smoothT);
    }

    const nMix = lerp(s0.nightMix, s1.nightMix, t);
    state.nightFactor = nMix;
    state.mood = moodValue;

    m.bulbGlow.emissiveIntensity = lerp(s0.bulbEm, s1.bulbEm, t);
    m.lanternRib.emissiveIntensity = lerp(s0.lantEm, s1.lantEm, t);
    m.rattan.emissiveIntensity = lerp(s0.rattanEm, s1.rattanEm, t);
    m.barShelfGlow.emissiveIntensity = lerp(s0.barEm, s1.barEm, t);
    m.barNiche.emissiveIntensity = lerp(s0.nicheEm, s1.nicheEm, t);
    m.warmPool.opacity = lerp(0.1, 0.34, nMix);
    m.signFace.emissiveIntensity = lerp(0.08, 0.45, Math.max(0, (moodValue - 0.45) * 2));
    if (fx.projectionMat) fx.projectionMat.emissiveIntensity = lerp(0.55, 1.45, nMix);
    m.emberGlow.color.setRGB(1.25, 1.08, 0.98);

    if (lampHaloPts) lampHaloPts.material.opacity = lerp(s0.lampHalo, s1.lampHalo, t);
    if (lantHaloPts) lantHaloPts.material.opacity = lerp(s0.lantHalo, s1.lantHalo, t);
    if (bulbHaloPts) bulbHaloPts.material.opacity = lerp(s0.bulbHalo, s1.bulbHalo, t);

    // Bar et braise : seules 2 PointLights actives dans la scène !
    if (fx.barLight) fx.barLight.intensity = lerp(5.5, 12, nMix);
    if (fx.fireLight) {
      const flicker = 0.86 + 0.14 * Math.sin(tSec * 13.7) + 0.09 * Math.sin(tSec * 29.3);
      fx.fireLight.intensity = (11 + 11 * nMix) * flicker;
    }

    if (fx.discoBall) {
      fx.discoBall.rotation.y = tSec * 0.32;
      fx.discoBall.rotation.z = Math.sin(tSec * 0.45) * 0.04;
    }
    if (fx.discoSparkles) {
      fx.discoSparkles.material.opacity = 0.1 + nMix * 0.55;
      fx.discoSparkles.rotation.y = tSec * 0.25;
    }

    const hPx = (renderer && renderer.domElement && renderer.domElement.height) || 800;
    updateFireAndEmbers(tSec, nMix, hPx);
  }

  return {
    root: sceneRoot,
    materials: m,
    textures,
    batchedMeshes,
    lampCount: fx.lampPoints.length,
    lanternCount: fx.lanternPoints.length,
    stringBulbCount: fx.bulbPoints.length,
    photoFramesCount: fx.clickablePhotos.length,
    clickablePhotos: fx.clickablePhotos,
    hotspots,
    chapters: CHAPTER_KEYFRAMES,
    logoSignMesh: fx.logoSignMesh,
    state,
    update,
    dispose() {
      if (envRT) envRT.dispose();
      skyDome.geometry.dispose();
      skyMat.dispose();
      frameDisposables.forEach((mat) => mat.dispose());
      [lampHaloPts, lantHaloPts, bulbHaloPts].forEach((p) => {
        if (p) { p.geometry.dispose(); p.material.dispose(); }
      });
      sunLight.shadow.map?.dispose();
    },
  };
}
