import * as THREE from '../vendor/three.module.min.js';
import { createTextureSet } from './textures.js';
import { createMaterials } from './materials.js';
import { Batcher } from './batcher.js';
import { buildArchitecture, buildSalonBambou, populateRoundTables } from './architecture.js';
import { addLiveEdgeTable } from './furniture.js';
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

  // Halo du soleil / coucher de soleil
  vec3 sd = normalize(uSunDir);
  float s = max(dot(d, sd), 0.0);
  col += uSunColor * (pow(s, 40.0) * 0.45 * uSunGlow + smoothstep(0.9982, 0.9994, s) * 1.6 * uSunGlow);

  // Étoiles de nuit tropicale
  if (uStarAlpha > 0.01 && h > 0.04) {
    vec3 sp = d * 290.0;
    vec3 cell = floor(sp);
    float r = hash(cell);
    if (r > 0.991) {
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

/** Arrêt de palettes lumineuses : fin d'après-midi -> heure dorée -> crépuscule -> nuit. */
const MOOD_STOPS = [
  {
    m: 0.0,
    top: '#58A9DD', horizon: '#CBE6E4', bottom: '#A89B7E',
    sunCol: '#FFF1D6', sunPos: [10, 26, 32], sunInt: 2.9, sunGlow: 0.65,
    hemiSky: '#E6F5FF', hemiGround: '#947148', hemiInt: 1.4,
    fog: '#C6DFDF', bulbEm: 0.3, lantEm: 0.35, rattanEm: 0.05, barEm: 1.7,
    lampHalo: 0.08, lantHalo: 0.12, bulbHalo: 0.05, stars: 0, exposure: 1.05, nightMix: 0.0,
  },
  {
    m: 0.42,
    top: '#4D7FB8', horizon: '#FFC27D', bottom: '#9D7651',
    sunCol: '#FFB35C', sunPos: [28, 9, 22], sunInt: 2.1, sunGlow: 1.0,
    hemiSky: '#FFE0B8', hemiGround: '#7B5735', hemiInt: 1.05,
    fog: '#E7B98C', bulbEm: 1.4, lantEm: 0.85, rattanEm: 0.25, barEm: 2.4,
    lampHalo: 0.28, lantHalo: 0.28, bulbHalo: 0.18, stars: 0, exposure: 1.08, nightMix: 0.25,
  },
  {
    m: 0.68,
    top: '#2A4674', horizon: '#DF7B5E', bottom: '#5A3E33',
    sunCol: '#FF8850', sunPos: [30, 4, -8], sunInt: 0.85, sunGlow: 0.8,
    hemiSky: '#8A9BC8', hemiGround: '#4E3524', hemiInt: 0.82,
    fog: '#6B6578', bulbEm: 2.8, lantEm: 1.6, rattanEm: 0.5, barEm: 3.0,
    lampHalo: 0.6, lantHalo: 0.6, bulbHalo: 0.5, stars: 0.28, exposure: 1.14, nightMix: 0.65,
  },
  {
    m: 1.0,
    top: '#07182E', horizon: '#173E50', bottom: '#14222C',
    sunCol: '#7A9BD4', sunPos: [-16, 34, -26], sunInt: 0.65, sunGlow: 0.0,
    hemiSky: '#3C688C', hemiGround: '#332319', hemiInt: 0.68,
    fog: '#132C3B', bulbEm: 3.8, lantEm: 2.3, rattanEm: 0.75, barEm: 3.5,
    lampHalo: 0.92, lantHalo: 0.88, bulbHalo: 0.88, stars: 1.0, exposure: 1.24, nightMix: 1.0,
  },
];

// Pré-calculer les couleurs Color en dehors de la boucle
MOOD_STOPS.forEach((s) => {
  s._top = new THREE.Color(s.top);
  s._horizon = new THREE.Color(s.horizon);
  s._bottom = new THREE.Color(s.bottom);
  s._sunCol = new THREE.Color(s.sunCol);
  s._hemiSky = new THREE.Color(s.hemiSky);
  s._hemiGround = new THREE.Color(s.hemiGround);
  s._fog = new THREE.Color(s.fog);
});

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function makeHaloPoints(positions, size, color, texture) {
  if (!positions.length) return null;
  const arr = new Float32Array(positions.length * 3);
  positions.forEach((p, i) => {
    arr[i * 3] = p.x;
    arr[i * 3 + 1] = p.y;
    arr[i * 3 + 2] = p.z;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const mat = new THREE.PointsMaterial({
    map: texture,
    color,
    size,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return pts;
}

/** Construit un cadre bois + passe-partout crème qui respecte le ratio exact de la photo réelle. */
function createPhotoFrame(m, texture, photoIndex, maxPhotoW = 1.12, maxPhotoH = 1.32, matW = 1.3, matH = 1.5) {
  const group = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(matW + 0.12, matH + 0.12, 0.07), m.woodDark);
  frame.castShadow = true;
  group.add(frame);

  const mat = new THREE.Mesh(new THREE.PlaneGeometry(matW, matH), m.creamWall);
  mat.position.z = 0.036;
  group.add(mat);

  const photoMat = new THREE.MeshStandardMaterial({
    color: '#E8DEC8',
    roughness: 0.5,
    emissive: new THREE.Color('#FFF4DE'),
    emissiveIntensity: 0.04,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), photoMat);
  plane.position.z = 0.042;
  plane.userData.photoIndex = photoIndex;
  plane.userData.isPhotoFrame = true;
  group.add(plane);

  // Petite plaque dorée sous le cadre
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.012), m.slabTop);
  plaque.position.set(0, -matH / 2 + 0.02, 0.045);
  group.add(plaque);

  const applyImageRatio = (img) => {
    const w = img.naturalWidth || img.width || 300;
    const h = img.naturalHeight || img.height || 300;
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

  if (texture) {
    photoMat.map = texture;
    photoMat.emissiveMap = texture;
    photoMat.emissiveIntensity = 0.07;
    photoMat.color.set('#FFFFFF');
    photoMat.needsUpdate = true;
    if (texture.image) applyImageRatio(texture.image);
    texture.__onFrameLoad = applyImageRatio;
  }
  return { group, plane, photoMat };
}

/**
 * Assemble l'intégralité du restaurant Café Delmar Cotonou en 3D.
 * Peut tourner dans un vrai navigateur (WebGL) comme dans un test Node sans canvas réel.
 */
export function createDelmarWorld({ scene, photoTextures = [], prebuiltTextures = null, prebuiltMaterials = null } = {}) {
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
    flames: [],
    smokeSprites: [],
    barLight: null,
    fireLight: null,
  };

  const b = new Batcher();

  // 1. Pavillon principal, chaume, fresques bambou, véranda, banquettes
  buildArchitecture(sceneRoot, b, m, textures, fx);
  populateRoundTables(b, m, addLiveEdgeTable);

  // 2. Portail d'entrée, enseigne ronde officielle, palmiers, bambous, jardinières, clôtures
  buildEntranceAndGarden(b, m, fx, textures);

  // 3. Bar rétroéclairé, cocktails photo 6, machine espresso, boule disco
  buildBar(b, m, fx, sceneRoot);

  // 4. Grillades au feu de bois et plats garnis (photos 9 et unnamed)
  buildGrillTerrace(b, m, fx, textures);

  // 5. Salon bambou aux banquettes rouges (photo 7)
  buildSalonBambou(b, m, fx);

  // 6. Grande cour extérieure : paillotes, barils café, guirlandes, écran de projection (photos 10-12)
  buildCourtyard(b, m, fx);

  // Fusion statique -> très peu d'appels de dessin GPU !
  const batchedMeshes = b.finalize(sceneRoot, { namePrefix: 'delmar-batch' });

  /* ================================================================= */
  /* CADRES PHOTOS RÉELS DANS L'ESPACE 3D (cliquables -> lightbox photo)   */
  /* ================================================================= */
  const addPhotoOnWallOrEasel = (photoIndex, x, y, z, ry, opts = {}) => {
    const item = GALLERY_ITEMS[photoIndex];
    const tex = photoTextures[photoIndex] || null;
    const { group, plane, photoMat } = createPhotoFrame(m, tex, photoIndex, opts.maxW || 1.12, opts.maxH || 1.32);
    group.position.set(x, y, z);
    group.rotation.y = ry;
    sceneRoot.add(group);
    fx.clickablePhotos.push(plane);

    // Si la texture charge en différé, mettre à jour le ratio dès réception de l'image
    if (!tex && typeof document !== 'undefined' && typeof Image !== 'undefined') {
      const img = new Image();
      img.onload = () => {
        const t = new THREE.Texture(img);
        t.colorSpace = THREE.SRGBColorSpace;
        t.needsUpdate = true;
        photoMat.map = t;
        photoMat.emissiveMap = t;
        photoMat.emissiveIntensity = 0.07;
        photoMat.color.set('#FFFFFF');
        photoMat.needsUpdate = true;
        const ratio = img.width / img.height;
        let pw = opts.maxW || 1.12;
        let ph = pw / ratio;
        const mh = opts.maxH || 1.32;
        if (ph > mh) { ph = mh; pw = ph * ratio; }
        plane.scale.set(pw, ph, 1);
      };
      img.src = item.src;
    }
    return group;
  };

  // Mur galerie en claire-voie de bambou du côté droit de la véranda (derrière les tables de droite)
  const galleryBackingB = new Batcher();
  galleryBackingB.box(m.bambooSlats, 0.14, 2.7, 17.5, 8.45, 1.35, 5.2);
  galleryBackingB.box(m.woodDark, 0.22, 0.16, 17.6, 8.42, 2.72, 5.2);
  galleryBackingB.finalize(sceneRoot, { namePrefix: 'galerie-mur-bois' });

  // Les indices correspondent à GALLERY_ITEMS :
  // 0 = grande véranda, 1 = poissons braisés, 2 = cocktails, 3 = banquettes rouges
  addPhotoOnWallOrEasel(1, 8.33, 1.85, 12.2, -Math.PI / 2);
  addPhotoOnWallOrEasel(2, 8.33, 1.85, 7.8, -Math.PI / 2);
  addPhotoOnWallOrEasel(0, 8.33, 1.85, 2.8, -Math.PI / 2, { maxW: 1.14, maxH: 1.24 });
  addPhotoOnWallOrEasel(6, 8.33, 1.85, -1.2, -Math.PI / 2, { maxW: 1.14, maxH: 1.24 });

  // Chevalets photo à l'extérieur près de l'entrée (vrais clichés en passe-partout)
  const addEasel = (photoIndex, x, z, ry) => {
    const holder = new THREE.Group();
    holder.position.set(x, 0, z);
    holder.rotation.y = ry;
    // Pieds du chevalet en bois
    const legGeo = new THREE.CylinderGeometry(0.035, 0.04, 2.1, 8);
    for (const [lx, lz, rz] of [[-0.55, 0.08, -0.12], [0.55, 0.08, 0.12], [0, -0.42, 0]]) {
      const leg = new THREE.Mesh(legGeo, m.woodDark);
      leg.position.set(lx, 0.95, lz);
      if (lx !== 0) leg.rotation.z = rz; else leg.rotation.x = -0.24;
      leg.castShadow = true;
      holder.add(leg);
    }
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.18), m.wood);
    shelf.position.set(0, 0.72, 0.1);
    holder.add(shelf);

    const framePack = addPhotoOnWallOrEasel(photoIndex, 0, 0, 0, 0);
    // addPhotoOnWallOrEasel l'a placé à l'origine du parent fx.sceneRoot -> re-positionner sur chevalet
    holder.add(framePack);
    framePack.position.set(0, 1.5, 0.02);
    sceneRoot.add(holder);
    return holder;
  };
  // Exposition photo physique des enseignes et du cadre autour de l'arrivée
  addEasel(7, -5.7, 21.8, 0.32);     // enseigne logo exacte (index 7 dans GALLERY_ITEMS)
  addEasel(10, 7.6, 22.2, -0.35);    // ambiance paillotes palmier (index 10)

  /* ================================================================= */
  /* HALOS DE LUMIÈRE (une seule géométrie Points par famille -> fluide)   */
  /* ================================================================= */
  const lampHaloPts = makeHaloPoints(fx.lampPoints, 1.5, '#FFBE5C', textures.glow);
  const lantHaloPts = makeHaloPoints(fx.lanternPoints, 1.25, '#FF5A2A', textures.glow);
  const bulbHaloPts = makeHaloPoints(fx.bulbPoints, 0.5, '#FFD27A', textures.glow);
  for (const h of [lampHaloPts, lantHaloPts, bulbHaloPts]) {
    if (h) sceneRoot.add(h);
  }

  /* ================================================================= */
  /* LUMIÈRES ET CIEL                                                    */
  /* ================================================================= */
  const skyUniforms = {
    uTop: { value: new THREE.Color('#58A9DD') },
    uHorizon: { value: new THREE.Color('#CBE6E4') },
    uBottom: { value: new THREE.Color('#A89B7E') },
    uSunColor: { value: new THREE.Color('#FFF1D6') },
    uSunDir: { value: new THREE.Vector3(10, 26, 32).normalize() },
    uStarAlpha: { value: 0 },
    uTime: { value: 0 },
    uSunGlow: { value: 0.7 },
  };
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(220, 32, 20),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
    })
  );
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -10;
  scene.add(skyDome);

  const hemiLight = new THREE.HemisphereLight('#E6F5FF', '#947148', 1.4);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#FFF1D6', 2.9);
  sunLight.position.set(10, 26, 32);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.left = -22;
  sunLight.shadow.camera.right = 22;
  sunLight.shadow.camera.top = 24;
  sunLight.shadow.camera.bottom = -24;
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 95;
  sunLight.shadow.bias = -0.0006;
  sunLight.shadow.normalBias = 0.04;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Lumières chaudes ponctuelles (seulement 5 au total pour rester très fluide sur mobile)
  const verandaLight = new THREE.PointLight('#FFD39A', 10, 22, 1.7);
  verandaLight.position.set(0.2, 3.6, 4.0);
  scene.add(verandaLight);

  const salonLight = new THREE.PointLight('#FFC984', 8, 16, 1.7);
  salonLight.position.set(-4.2, 3.0, -26.8);
  scene.add(salonLight);

  // BarLight et FireLight créés dans venues.js et ajoutés à fx.sceneRoot (2 pointlights de plus)
  const courtyardLight = new THREE.PointLight('#FFB55C', 12, 32, 1.6);
  courtyardLight.position.set(0, 5.2, -44.0);
  scene.add(courtyardLight);

  // Si venues.js a déjà ajouté barLight et fireLight au sceneRoot, ils sont comptés -> total 5 pointlights

  /* ================================================================= */
  /* ÉTAT INTERNE ET MISE À JOUR                                          */
  /* ================================================================= */
  const state = {
    mood: 0.04,
    nightFactor: 0,
    elapsed: 0,
  };

  function sampleMood(mood) {
    const mv = Math.max(0, Math.min(1, mood));
    let i = 0;
    while (i < MOOD_STOPS.length - 2 && mv > MOOD_STOPS[i + 1].m) i++;
    const s0 = MOOD_STOPS[i];
    const s1 = MOOD_STOPS[i + 1];
    const t = Math.max(0, Math.min(1, (mv - s0.m) / (s1.m - s0.m)));
    return { s0, s1, t };
  }

  function update(dt, elapsed, moodValue, cameraPosition, cameraFocus) {
    state.mood = moodValue;
    state.elapsed = elapsed;
    const { s0, s1, t } = sampleMood(moodValue);

    // Lerp couleurs du ciel, lumières et brouillard
    skyUniforms.uTop.value.copy(s0._top).lerp(s1._top, t);
    skyUniforms.uHorizon.value.copy(s0._horizon).lerp(s1._horizon, t);
    skyUniforms.uBottom.value.copy(s0._bottom).lerp(s1._bottom, t);
    skyUniforms.uSunColor.value.copy(s0._sunCol).lerp(s1._sunCol, t);
    skyUniforms.uStarAlpha.value = lerp(s0.stars, s1.stars, t);
    skyUniforms.uTime.value = elapsed;
    skyUniforms.uSunGlow.value = lerp(s0.sunGlow, s1.sunGlow, t);
    skyUniforms.uSunDir.value.set(
      lerp(s0.sunPos[0], s1.sunPos[0], t),
      lerp(s0.sunPos[1], s1.sunPos[1], t),
      lerp(s0.sunPos[2], s1.sunPos[2], t)
    ).normalize();

    // Le dôme céleste suit toujours la caméra
    skyDome.position.copy(cameraPosition || new THREE.Vector3());

    hemiLight.color.copy(s0._hemiSky).lerp(s1._hemiSky, t);
    hemiLight.groundColor.copy(s0._hemiGround).lerp(s1._hemiGround, t);
    hemiLight.intensity = lerp(s0.hemiInt, s1.hemiInt, t);

    sunLight.color.copy(s0._sunCol).lerp(s1._sunCol, t);
    sunLight.intensity = lerp(s0.sunInt, s1.sunInt, t);

    // La boîte d'ombres suit le point regardé pour garder des ombres nettes tout au long de la visite
    const focus = cameraFocus || new THREE.Vector3(0, 0, 0);
    const sd = skyUniforms.uSunDir.value;
    sunLight.position.set(focus.x + sd.x * 38, Math.max(8, sd.y * 48), focus.z + sd.z * 38);
    sunLight.target.position.copy(focus);
    sunLight.target.updateMatrixWorld();

    if (scene.fog && scene.fog.isFog) {
      scene.fog.color.copy(s0._fog).lerp(s1._fog, t);
    }

    // Émission lumineuse des ampoules, lanternes, suspensions et étagères du bar
    const bulbEm = lerp(s0.bulbEm, s1.bulbEm, t);
    m.bulbGlow.emissiveIntensity = bulbEm;
    m.lanternRed.emissiveIntensity = lerp(s0.lantEm, s1.lantEm, t);
    m.rattan.emissiveIntensity = lerp(s0.rattanEm, s1.rattanEm, t);
    m.barShelfGlow.emissiveIntensity = lerp(s0.barEm, s1.barEm, t);
    m.signFace.emissiveIntensity = lerp(0.05, 0.42, Math.max(0, (moodValue - 0.5) * 2));
    if (fx.projectionMat) fx.projectionMat.emissiveIntensity = lerp(0.35, 1.35, lerp(s0.nightMix, s1.nightMix, t));

    // Halos additifs
    if (lampHaloPts) lampHaloPts.material.opacity = lerp(s0.lampHalo, s1.lampHalo, t);
    if (lantHaloPts) lantHaloPts.material.opacity = lerp(s0.lantHalo, s1.lantHalo, t);
    if (bulbHaloPts) bulbHaloPts.material.opacity = lerp(s0.bulbHalo, s1.bulbHalo, t);

    // Intensité des PointLights selon l'heure de la visite
    const nMix = lerp(s0.nightMix, s1.nightMix, t);
    state.nightFactor = nMix;
    verandaLight.intensity = lerp(5, 30, nMix);
    salonLight.intensity = lerp(5, 24, nMix);
    courtyardLight.intensity = lerp(0, 36, nMix);

    if (fx.barLight) fx.barLight.intensity = lerp(9, 32, nMix);
    if (fx.fireLight) {
      const flicker = 0.85 + 0.15 * Math.sin(elapsed * 13.7) + 0.08 * Math.sin(elapsed * 31.1);
      fx.fireLight.intensity = (14 + 12 * nMix) * flicker;
    }

    // Boule à facettes qui tourne doucement sous le bar
    if (fx.discoBall) fx.discoBall.rotation.y = elapsed * 0.35;

    // Flammes du grill qui dansent
    fx.flames.forEach((f) => {
      const ph = f.userData.phase || 0;
      const pulse = 0.65 + 0.5 * Math.abs(Math.sin(elapsed * 9.5 + ph)) + 0.18 * Math.sin(elapsed * 23 + ph);
      f.scale.set(0.85 + 0.2 * Math.sin(elapsed * 11 + ph), pulse, 0.85);
      f.position.y = 1.13 + (0.36 * pulse) / 2 - 0.12;
    });

    // Fumée douce montant de la braise
    fx.smokeSprites.forEach((sp) => {
      const prog = (elapsed * 0.16 + sp.userData.offset) % 1;
      sp.position.set(
        -10.75 + Math.sin(prog * 6 + sp.userData.offset * 20) * 0.35 * prog,
        1.35 + prog * 4.4,
        -18.0 + prog * 0.8
      );
      const s = 0.5 + prog * 2.1;
      sp.scale.set(s, s, s);
      sp.material.opacity = Math.sin(prog * Math.PI) * 0.24 * (1 - nMix * 0.25);
    });
  }

  const hotspots = HOTSPOT_DEFS.map((h) => ({
    ...h,
    vector: new THREE.Vector3(h.position[0], h.position[1], h.position[2]),
  }));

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
  };
}

