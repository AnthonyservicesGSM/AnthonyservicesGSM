// Chargement du restaurant 3D, sondes de reflets et rendu.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { lisse } from './parcours.js';
import { U, lisserLumiere, matLM, matSol, matVC, matLampe, matImage, matPhoto, matCiel, matMiroir, matVitre, matVerre, halos } from './matieres.js';

const attendre = () => new Promise((r) => requestAnimationFrame(() => r()));

export class Monde {
  constructor(canvas, { leger = false, photos = [] } = {}) {
    this.leger = leger; this.photos = photos;
    const r = this.rendu = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false });
    r.setClearColor(0x0a1122, 1); r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.racine = new THREE.Group(); this.scene.add(this.racine);
    this.camera = new THREE.PerspectiveCamera(50, 1, .06, 140);
    this.objets = {}; this.portes = {}; this.cadres = []; this.decalage = { x: 0, y: 0 };
    this.allege = 1; this.qualiteReflet = true;
  }

  async tex(url, { repete = false, mip = true, aniso = 1, droit = false } = {}) {
    const img = new Image(); img.decoding = 'async'; img.src = url; await img.decode();
    const t = new THREE.Texture(img); t.colorSpace = THREE.NoColorSpace; t.flipY = !droit; t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    if (repete) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(aniso, this.rendu.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t;
  }

  async charger(base, suivi = () => {}) {
    const m = this.leger ? '-m' : '', d = base + '3d/'; let fait = 0; const total = 17, pas = (p) => p.then((x) => { suivi(Math.min(.97, ++fait / total)); return x; });
    const R = { repete: true, aniso: 8 };
    const gltf = pas(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(d + 'restaurant.glb'));
    const [g, LI, LE, sol, chene, clair, dore, cuir, bitume, flaques, peint, fleurs, geo, porte, carte, ciel] = await Promise.all([gltf,
      pas(this.tex(`${d}lumiere-dedans${m}.webp`, { mip: false })), pas(this.tex(`${d}lumiere-dehors${m}.webp`, { mip: false })),
      pas(this.tex(`${d}sol${m}.webp`, R)), pas(this.tex(d + 'chene.webp', R)), pas(this.tex(d + 'chene-clair.webp', R)), pas(this.tex(d + 'bois-dore.webp', R)), pas(this.tex(d + 'cuir.webp', R)),
      pas(this.tex(d + 'bitume.webp', R)), pas(this.tex(d + 'flaques.webp', { repete: true })), pas(this.tex(d + 'peinture.webp', { repete: true })),
      pas(this.tex(d + 'tableau-fleurs.webp', { aniso: 4, droit: true })), pas(this.tex(d + 'tableau-geometrique.webp', { droit: true })), pas(this.tex(d + 'porte-menu.webp', { aniso: 4, droit: true })), pas(this.tex(d + 'carte-table.webp', { aniso: 8, droit: true })), pas(this.tex(d + 'ciel.webp', { mip: false }))]);
    const info = this.info = g.scene.userData.verres ? g.scene.userData : g.scene.children[0]?.userData?.verres ? g.scene.children[0].userData : g.parser.json.scenes[0].extras;
    const K = info.uvK, vc = (tex, rug, teinte = 1) => matVC({ tex, uvK: K, rug, teinte }), plain = matVC({}), ecart = info.ecartTeinte;
    this.lumieres = [LI, LE].map((image) => ({ image, lm: { value: image } })); const [LD, LH] = this.lumieres;
    const dedans = { lumiere: { lm: LD.lm, echelle: info.echelleDedans, ton: info.teinteDedans, ecart }, uvK: K }, dehors = { lumiere: { lm: LH.lm, echelle: info.echelleDehors, ton: info.teinteDehors, ecart }, uvK: K };
    const mats = {
      lm_int_floor: matLM({ ...dedans, tex: sol, rug: .40, bump: 1.1 }), lm_int_oak: matLM({ ...dedans, tex: chene, rug: .34, bump: .5 }), lm_int_oakLight: matLM({ ...dedans, tex: clair, rug: .5 }), lm_int_plain: matLM({ ...dedans, relief: peint }),
      lm_ext_asphalt: matSol({ ...dehors, tex: bitume, flaques, humide: 1 }), lm_ext_sidewalk: matSol({ ...dehors, tex: bitume, flaques, humide: .72, teinte: 2.1 }), lm_ext_plain: matLM({ ...dehors, relief: peint }),
      emit_warm: matLampe([1, .80, .56], 9), emit_cool: matLampe([.96, .98, 1], 7), emit_fenetre: matLampe([1, .62, .32], .62),
      pl_floral: matImage(fleurs, .95), pl_abstract: matImage(geo, .95), pl_menuBoard: matImage(porte, 1.05), pl_menuCard: matImage(carte, 1.12), pl_mirror: matMiroir(),
    };
    const cuirM = vc(cuir, .42, [.86, 1, 1.22]), doreM = vc(dore, .45), clairM = vc(clair, .5), vitreE = matVitre(1), vitreI = matVitre(0), verre = matVerre();
    for (const [k, p] of Object.entries(info.portes)) { const grp = new THREE.Group(); grp.position.set(...p); this.racine.add(grp); this.portes[k] = grp; }
    const aPlacer = []; g.scene.traverse((o) => { if (o.isMesh) aPlacer.push(o); });
    g.scene.updateMatrixWorld(true);
    for (const o of aPlacer) {
      const n = o.name; this.objets[n] = o; let parent = this.racine; o.frustumCulled = true;
      if (mats[n]) o.material = mats[n];
      else if (n.startsWith('vc_')) { o.material = n.endsWith('leather') ? cuirM : n.endsWith('goldWood') ? doreM : n.endsWith('oakLight') ? clairM : plain; const q = n.split('_')[1]; if (this.portes[q]) parent = this.portes[q]; }
      else if (n.startsWith('glass_')) { const q = n.split('_')[1]; o.material = q === 'int' || q === 'sas' ? vitreI : vitreE; o.renderOrder = 3; if (this.portes[q]) parent = this.portes[q]; }
      else if (n.startsWith('pl_photo_')) { const id = n.slice(9), i = this.photos.findIndex((p) => p.id === id); o.material = matPhoto(null); o.userData.photo = i; this.cadres.push(o); }
      else if (n.startsWith('verre_')) { this.verres(o, info.verres.filter((v) => v[0] === n.slice(6)), verre); continue; }
      const mw = o.matrixWorld.clone(); parent.add(o); mw.decompose(o.position, o.quaternion, o.scale);
    }
    const c = new THREE.Mesh(new THREE.SphereGeometry(120, 40, 20), matCiel(ciel)); c.position.set(6, 0, -4); c.renderOrder = -5; this.racine.add(c); this.ciel = c;
    const h = [], W = [1, .72, .42], F = [.85, .92, 1], S = [1, .58, .24];
    for (const l of info.lampes) {
      if (l.t === 'strip') { const n = 7; for (let i = 0; i < n; i++) { const a = (i / (n - 1) - .5) * l.L * .9; h.push({ p: l.axe === 'xz' ? [l.p[0] + a, l.p[1] + .02, l.p[2] + .02] : [l.p[0] + .02, l.p[1] + .02, l.p[2] - a], s: .55, c: F.map((v) => v * .13) }); } }
      else if (l.c === 'street') h.push({ p: l.p, s: 2.6, c: S.map((v) => v * .5) });
      else if (l.t === 'point') h.push({ p: l.p, s: 1.3, c: W.map((v) => v * .26) });
      else if (l.t === 'spot' && l.p[1] > 2.05) h.push({ p: [l.p[0], l.p[1] - .02, l.p[2]], s: .34, c: W.map((v) => v * .34) });
    }
    this.halos = halos(h); this.racine.add(this.halos);
    this.photosChargees = false; await attendre();
  }

  verres(o, liste, mat) {
    const im = new THREE.InstancedMesh(o.geometry, mat, liste.length), M = new THREE.Matrix4(), Q = new THREE.Matrix4(); o.updateMatrixWorld(true);
    liste.forEach((v, i) => { M.makeRotationY((v[4] * Math.PI) / 180).setPosition(v[1], v[2], v[3]); Q.multiplyMatrices(M, o.matrixWorld); im.setMatrixAt(i, Q); });
    im.frustumCulled = false; im.renderOrder = 4; this.racine.add(im); (this.verrerie ||= []).push(im);
  }

  /** Compile les matières, envoie les textures puis capture les reflets de chaque pièce. */
  async preparer() {
    const r = this.rendu, vide = new THREE.WebGLCubeRenderTarget(4); for (const k of ['tExt', 'tBar', 'tSal', 'tGal']) U[k].value = vide.texture;
    this.vide2 = new THREE.WebGLRenderTarget(4, 4); U.tSol.value = this.vide2.texture;
    for (const l of this.lumieres) { l.lm.value = lisserLumiere(r, l.image).texture; await attendre(); }
    const vus = new Set(); this.racine.traverse((o) => { const u = o.material?.uniforms; if (u) for (const v of Object.values(u)) if (v.value?.isTexture && v.value.image && !v.value.isRenderTargetTexture) vus.add(v.value); });
    for (const t of vus) { r.initTexture(t); await attendre(); }
    if (r.compileAsync) await r.compileAsync(this.scene, this.camera).catch(() => {});
    const sondes = { tExt: [6, 1.5, 4.5, 256], tBar: [8.2, 1.55, -2.3, 256], tSal: [2.5, 1.55, -3.3, this.leger ? 384 : 512], tGal: [2.4, 1.55, -9.4, 256] };
    const cible = {}; U.uLin.value = 1; U.uEnv.value = 0; this.halos.visible = false; for (const v of this.verrerie) v.visible = false;
    for (const [k, [x, y, z, s]] of Object.entries(sondes)) {
      const rt = new THREE.WebGLCubeRenderTarget(s, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), cc = new THREE.CubeCamera(.05, 130, rt);
      cc.position.set(x, y, z); this.scene.add(cc); cc.updateMatrixWorld(true); U.uCam.value.set(x, y, z); cc.update(r, this.scene); this.scene.remove(cc); cible[k] = rt.texture; await attendre();
    }
    for (const k in cible) U[k].value = cible[k];
    this.halos.visible = true; for (const v of this.verrerie) v.visible = true; U.uLin.value = 0; U.uEnv.value = 1; U.uLod.value = 6.2;
    this.rtSol = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true }); this.taille();
  }

  /** Les photos des cadres arrivent après l'ouverture : elles ne retardent pas l'entrée. */
  async chargerPhotos() {
    if (this.photosChargees) return; this.photosChargees = true;
    for (const o of this.cadres) {
      const p = this.photos[o.userData.photo]; if (!p) continue;
      try { const t = await this.tex(p.cadre, { aniso: 4, droit: true }); this.rendu.initTexture(t); o.material.uniforms.tTex.value = t; o.material.uniforms.uVis.value = 1; this.aRendre = true; await attendre(); } catch { /* photo indisponible : le cadre reste sombre */ }
    }
  }

  taille() {
    const w = window.innerWidth, c = this.rendu.domElement, h = c.clientHeight || window.innerHeight; this.l = c.clientWidth || w; this.h = h;
    // définition : celle de l'écran, plafonnée à 2 et à 3,7 millions de pixels
    this.densite = this.allege * Math.max(.8, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3.7e6 / (this.l * h)))); this.rendu.setPixelRatio(this.densite); this.rendu.setSize(this.l, h, false); const b = this.rendu.getDrawingBufferSize(new THREE.Vector2()); U.uRes.value.copy(b);
    this.rtSol?.setSize(Math.max(8, b.x >> 1), Math.max(8, b.y >> 1)); this.halos.material.uniforms.uH.value = b.y; this.aRendre = true;
  }

  /** Portes : elles s'ouvrent à l'approche ; celle du sas se referme derrière le visiteur, qui voit alors toute l'enseigne du bar. */
  portesA(t) {
    const o = lisse(1.25, 1.95, t) * (1 - lisse(5, 5.3, t)), s = lisse(1.75, 2.55, t) * (1 - lisse(3.5, 3.9, t));
    if (this.portes.porte) this.portes.porte.rotation.y = o * 1.62; if (this.portes.sas) this.portes.sas.rotation.y = -s * 1.55;
  }

  alleger() {
    if (this.densite > 1.05) { this.allege *= .78; this.taille(); } else if (this.qualiteReflet) this.qualiteReflet = false; else if (this.densite > .65) { this.allege *= .8; this.taille(); }
  }

  /** etat : {p, r, f, e} ; regard : {x, y} en radians ; decalage : cadrage décentré pour laisser la place aux textes. */
  poser(etat, regard, dec = { x: 0, y: 0 }) {
    const c = this.camera; c.position.set(...etat.p); c.up.set(0, 1, 0); c.lookAt(...etat.r); c.rotation.reorder('YXZ'); c.rotation.y += regard.x; c.rotation.x = Math.max(-1.2, Math.min(1.1, c.rotation.x + regard.y)); c.rotation.z = 0;
    c.fov = etat.f; c.aspect = this.l / this.h; c.updateProjectionMatrix(); c.projectionMatrix.elements[8] = -dec.x; c.projectionMatrix.elements[9] = -dec.y; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld(true);
    U.uCam.value.copy(c.position); U.uExpo.value = etat.e; const k = lisse(.9, -1.4, c.position.z); U.uBal.value.set(1 - .05 * k, 1, 1 + .17 * k); U.uSat.value = 1.07 - .02 * k; U.uDehors.value = c.position.z > 0 ? 1 : 0;
  }

  rendre() {
    const r = this.rendu, dehors = this.camera.position.z > -.2; r.info.reset();
    if (dehors && this.qualiteReflet && this.rtSol) {
      const cacher = [this.objets.lm_ext_asphalt, this.objets.lm_ext_sidewalk, this.halos, this.objets.glass_ext, this.objets.glass_int, ...this.verrerie]; for (const o of cacher) o.visible = false;
      this.racine.scale.y = -1; this.racine.position.y = -.54; U.uLin.value = 1; U.uEnv.value = 0; r.setRenderTarget(this.rtSol); r.clear(); r.render(this.scene, this.camera);
      this.racine.scale.y = 1; this.racine.position.y = 0; U.uLin.value = 0; U.uEnv.value = 1; r.setRenderTarget(null); for (const o of cacher) o.visible = true; U.tSol.value = this.rtSol.texture; U.uSol.value = 1;
    } else U.uSol.value = 0;
    r.render(this.scene, this.camera);
  }

  /** Photo encadrée sous le doigt ou la souris. */
  viser(x, y) {
    const v = new THREE.Vector2((x / this.l) * 2 - 1, 1 - (y / this.h) * 2), rc = new THREE.Raycaster(); rc.near = .05; rc.far = 6; rc.setFromCamera(v, this.camera);
    const t = rc.intersectObjects(this.cadres, false)[0]; return t ? t.object.userData.photo : -1;
  }
}
