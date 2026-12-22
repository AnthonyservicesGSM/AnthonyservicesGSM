// Fabrique les avatars : corps allégé, garde-robe, combinaison matelassée, masques anti-traversée, gestes.
// Originaux CC0 dans RAW (voir telecharger-assets.mjs) : humanforge/ (MakeHuman) et UAL1.glb, UAL2.glb (Quaternius).
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { encodeToKTX2 } from 'ktx2-encoder';
import { bibliotheque, osMonde, recaler } from './avatars/gestes.mjs';
import { CHAUSSURES, CHEVEUX, COMBI, CORPS, GESTES, PEAUX, SHORTS, TENUES } from './avatars/garde-robe.mjs';
import * as G from './avatars/geo.mjs';
import { combinaison } from './avatars/combinaison.mjs';
import { peindreNoel } from './avatars/tricot.mjs';

const RAW = process.env.RAW ?? '.cache/raw', SORTIE = 'public/assets/avatars', H = `${RAW}/humanforge`;
// avec un ou plusieurs noms de pièces en argument, seules celles-ci sont réécrites
const SEULEMENT = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const RAPIDE = process.argv.includes('--sans-textures');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
MeshoptSimplifier.useExperimentalFeatures = true;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

// ---------- moteur d'ajustement des vêtements (humanforge, MIT), assemblé à la volée
const rr = createRequire(createRequire(path.resolve('package.json')).resolve('vite/package.json'));
const { rolldown } = await import(pathToFileURL(rr.resolve('rolldown')).href);
fs.mkdirSync('.cache', { recursive: true });
await (await rolldown({ input: `${H}/src/human/index.ts`, external: [/^three/, 'fflate'], platform: 'node' })).write({ file: '.cache/humain.mjs', format: 'esm' });
const { HumanAvatar, loadHumanPackage } = await import(pathToFileURL(path.resolve('.cache/humain.mjs')).href);
const lire = async (u) => { const b = fs.readFileSync(u); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const pkg = await loadHumanPackage(`${H}/assets/human`, { fetch: lire, loadTexture: async () => new THREE.Texture() });
const fiche = (kind, id) => pkg.manifest.proxies.find((p) => p.kind === kind && p.id === id);

// ---------- textures
const imageDecoder = async (b) => { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
const cache = new Map();
async function ktx(cle, img, { normale = false, qualite = 190 } = {}) {
  if (RAPIDE) return new Uint8Array(await img().then((i) => i.webp({ quality: 85 }).toBuffer()));
  if (!cache.has(cle)) cache.set(cle, encodeToKTX2(new Uint8Array(await (await img()).png().toBuffer()), { isUASTC: false, qualityLevel: normale ? 235 : qualite, compressionLevel: 2, generateMipmap: true, isPerceptual: !normale, isSetKTX2SRGBTransferFunc: !normale, imageDecoder }));
  return cache.get(cle);
}
const MIME = RAPIDE ? 'image/webp' : 'image/ktx2';
const lin = (hex) => new THREE.Color(hex).toArray();
/** image de couleur : en gris clair si la pièce est reteinte */
async function image(source, taille, gris) {
  let s = sharp(`${H}/assets/human/${source}`).resize(taille, taille);
  if (!gris) return s;
  const { data, info } = await s.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let m = 0, n = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 128) { m += Math.max(data[i], data[i + 1], data[i + 2]); n++; }
  m /= n;
  for (let i = 0; i < data.length; i += 4) { const l = Math.min(255, 205 * gris * Math.pow(Math.max(data[i], data[i + 1], data[i + 2]) / m, 0.8) * 0.82); data[i] = data[i + 1] = data[i + 2] = l; }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } });
}

/** Écrit une pièce : positions exactes, reste quantifié, masque « caché par… » dans _CACHE. */
async function ecrire(fichier, parts, { clips, squelette } = {}) {
  if (SEULEMENT.length && !SEULEMENT.some((n) => fichier.includes(n))) return;
  const doc = new Document();
  const buf = doc.createBuffer(), sc = doc.createScene();
  if (!RAPIDE) doc.createExtension(KHRTextureBasisu).setRequired(true);
  for (const p of parts) {
    const g = p.g, acc = (t, a, norm = false) => doc.createAccessor().setType(t).setArray(a).setNormalized(norm).setBuffer(buf);
    const n = G.nb(g), jw = new Uint8Array(n * 4), no = new Int16Array(n * 3);
    for (let i = 0; i < n; i++) {
      const w = [0, 1, 2, 3].map((k) => Math.round(g.jw[i * 4 + k] * 255)); w[0] += 255 - w[0] - w[1] - w[2] - w[3]; jw.set(w, i * 4);
      for (let k = 0; k < 3; k++) no[i * 3 + k] = Math.round(THREE.MathUtils.clamp(g.nor[i * 3 + k], -1, 1) * 32767);
    }
    const prim = doc.createPrimitive().setIndices(acc('SCALAR', n < 65536 ? Uint16Array.from(g.idx) : g.idx))
      .setAttribute('POSITION', acc('VEC3', g.pos)).setAttribute('NORMAL', acc('VEC3', no, true)).setAttribute('TEXCOORD_0', acc('VEC2', g.uv))
      .setAttribute('JOINTS_0', acc('VEC4', Uint8Array.from(g.ji))).setAttribute('WEIGHTS_0', acc('VEC4', jw, true));
    if (p.masque) prim.setAttribute('_CACHE', acc('SCALAR', Float32Array.from(p.masque)));
    for (const [nom, d] of Object.entries(p.cibles ?? {})) prim.addTarget(doc.createPrimitiveTarget(nom).setAttribute('POSITION', acc('VEC3', d)));
    const m = doc.createMaterial(p.nom).setMetallicFactor(p.metal ?? 0).setRoughnessFactor(p.rugosite ?? 0.85).setDoubleSided(!!p.double);
    if (p.couleur) m.setBaseColorFactor([...lin(p.couleur), 1]);
    if (p.alpha) m.setAlphaMode(p.alpha).setAlphaCutoff(p.seuil ?? 0.5);
    if (p.carte) m.setBaseColorTexture(doc.createTexture('c').setImage(await p.carte()).setMimeType(MIME));
    if (p.normale) m.setNormalTexture(doc.createTexture('n').setImage(await p.normale()).setMimeType(MIME)).setNormalScale(p.force ?? 1);
    prim.setMaterial(m);
    const mesh = doc.createMesh(p.nom).addPrimitive(prim);
    if (p.cibles) mesh.setExtras({ targetNames: Object.keys(p.cibles) }).setWeights(Object.keys(p.cibles).map(() => 0));
    sc.addChild(doc.createNode(p.nom).setMesh(mesh));
  }
  if (squelette) {
    const os = squelette.map((b, i) => doc.createNode(b.nom).setExtras({ rang: i }));
    squelette.forEach((b, i) => {
      const p = b.parent < 0 ? [0, 0, 0] : squelette[b.parent].tete;
      os[i].setTranslation(b.tete.map((v, k) => v - p[k]));
      b.parent < 0 ? sc.addChild(os[i]) : os[b.parent].addChild(os[i]);
    });
    for (const c of clips) {
      const a = doc.createAnimation(c.nom), t = doc.createAccessor().setType('SCALAR').setArray(Float32Array.from(c.temps)).setBuffer(buf);
      const piste = (n, chemin, type, v) => { const s = doc.createAnimationSampler().setInput(t).setOutput(doc.createAccessor().setType(type).setArray(v).setBuffer(buf)); a.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(n).setTargetPath(chemin).setSampler(s)); };
      squelette.forEach((b, i) => piste(os[i], 'rotation', 'VEC4', Float32Array.from(c.rot[i].flatMap((q) => q.toArray()))));
      piste(os[0], 'translation', 'VEC3', Float32Array.from(c.hanches.flatMap((v) => v.toArray())));
    }
  }
  await doc.transform(dedup(), resample({ tolerance: 0.0008 }), prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 16, pattern: /^(TEXCOORD|WEIGHTS)/, patternTargets: /^$/ }));
  fs.mkdirSync(path.dirname(fichier), { recursive: true });
  await io.write(fichier, doc);
  console.log('  ' + path.relative(SORTIE, fichier).padEnd(26), String(parts.reduce((s, p) => s + p.g.idx.length / 3, 0)).padStart(6), 'triangles', String((fs.statSync(fichier).size / 1024) | 0).padStart(5), 'Ko');
}

const libs = { UAL1: bibliotheque(await io.read(`${RAW}/UAL1.glb`)), UAL2: bibliotheque(await io.read(`${RAW}/UAL2.glb`)) };

for (const sexe of ['femme', 'homme']) {
  console.log(sexe);
  const reglage = CORPS[sexe];
  // ---------- le corps habillé d'une tenue, en pose de repos
  const e = { v: 1 };
  async function habiller(clothes, hair = null) {
    const a = new HumanAvatar(pkg);
    await a.setConfig({ ...reglage, clothes, hair, detail: {} });
    const h = a.metrics().height;
    e.v = reglage.taille / h;
    const par = Object.fromEntries(a.group.children.map((c) => [c.name, c]));
    const prendre = (n) => { const g = G.depuis(par[n]); for (let i = 0; i < g.pos.length; i++) g.pos[i] *= e.v; return g; };
    return { a, par, prendre };
  }
  const nu = await habiller([]);
  const corps0 = G.normales(nu.prendre('body')); // peau complète, sans vêtement
  const squelette = pkg.manifest.bones.map((b, i) => ({ nom: b.name.replace('mixamorig:', ''), parent: b.parent, tete: nu.a.bones[i].getWorldPosition(new THREE.Vector3()).multiplyScalar(e.v).toArray() }));
  const os = (n) => new THREE.Vector3(...squelette.find((b) => b.nom === n).tete);
  os.indice = (n) => squelette.findIndex((b) => b.nom === n);
  const indices = (r) => new Set(squelette.map((b, i) => (r.test(b.nom) ? i : -1)));
  os.bras = indices(/^(Left|Right)(Arm|ForeArm|Hand)/); os.main = indices(/^(Left|Right)Hand/);
  const pieces = {}; // identifiant → { g, options }
  const vetement = async (de) => (await habiller([de])).prendre('clothes-' + de);
  const EST_HAUT = (m) => m.y1 > 0.62 * reglage.taille || m.y0 > 0.6 * reglage.taille;
  const partie = (g, haut) => { const l = G.morceaux(g).filter((m) => EST_HAUT(m) === haut); return G.compacter(g, l.flatMap((m) => m.tris)); };
  const matiere = (de, o, prefixe = 'clothes') => {
    const f = fiche(prefixe === 'clothes' ? 'clothes' : 'hair', de), t = 1024;
    return {
      carte: () => ktx(f.texture + (o.gris ?? '') + t, () => image(f.texture, Math.min(t, f.textureSize), o.gris)),
      normale: f.normalTexture ? () => ktx(f.normalTexture, async () => sharp(`${H}/assets/human/${f.normalTexture}`).resize(512, 512).removeAlpha(), { normale: true }) : null,
      couleur: o.couleur, rugosite: f.roughness ?? 0.85, double: true,
    };
  };

  // ---------- hauts et bas
  for (const [i, t] of TENUES[sexe].entries()) {
    let h = partie(await vetement(t.haut.de), true), b = partie(await vetement(t.bas.de), false);
    h = G.simplifier(G.normales(h), t.haut.tris); b = G.simplifier(G.normales(b), t.bas.tris);
    let mh = matiere(t.haut.de, t.haut);
    if (t.haut.motif === 'noel') mh = { ...(await peindreNoel(h, t.haut.teinte, os, ktx, sharp)), double: true, rugosite: 0.95 };
    pieces[`haut-${i + 1}`] = { g: h, m: mh };
    pieces[`bas-${i + 1}`] = { g: b, m: matiere(t.bas.de, t.bas) };
  }
  // ---------- shorts
  for (const [i, s] of SHORTS[sexe].entries()) {
    let g = partie(await vetement(s.de), false);
    const hanche = os('LeftUpLeg'), genou = os('LeftLeg'), y = THREE.MathUtils.lerp(hanche.y, genou.y, s.longueur ?? 0);
    const axe = (x, yy) => { const k = (hanche.y - yy) / (hanche.y - genou.y); return [Math.sign(x) * THREE.MathUtils.lerp(hanche.x, genou.x, k), THREE.MathUtils.lerp(hanche.z, genou.z, k)]; };
    if (!s.tel) {
      // plis du jean lissés : un short tombe droit
      G.lisser(g, 14, 0.6, (v) => THREE.MathUtils.smoothstep(hanche.y - 0.09 - g.pos[v * 3 + 1], 0, 0.08));
      const entre = hanche.y - 0.09; // sous l'entrejambe, le tissu s'évase
      for (let v = 0; v < G.nb(g); v++) {
        const [px, py, pz] = [g.pos[v * 3], g.pos[v * 3 + 1], g.pos[v * 3 + 2]], k = THREE.MathUtils.smoothstep(entre - py, 0, entre - y) * s.ample;
        if (k <= 0) continue;
        const a = axe(px, py), dehors = Math.abs(px) > Math.abs(a[0]) ? 1 : 0.35;
        g.pos[v * 3] += (px - a[0]) * k * dehors; g.pos[v * 3 + 2] += (pz - a[1]) * k;
      }
      G.normales(G.ecarter(g, corps0, 0.008, (p) => p.y < hanche.y - 0.1));
      G.lisser(g, 3, 0.5, (v) => THREE.MathUtils.smoothstep(hanche.y - 0.09 - g.pos[v * 3 + 1], 0, 0.08));
      g = G.couper(g, () => y, { axe, epaisseur: 0.013 });
    } else g = G.simplifier(G.normales(g), s.tris);
    let m = matiere(s.de, s);
    if (s.tissu) {
      for (let v = 0; v < g.uv.length; v++) g.uv[v] *= s.repete;
      const f = (n) => `${H}/assets/human/textures/${s.tissu}${n}.webp`;
      m = { carte: () => ktx(s.tissu, async () => sharp(f('')).resize(256, 256).removeAlpha()), normale: () => ktx(s.tissu + 'n', async () => sharp(f('_n')).resize(256, 256).removeAlpha(), { normale: true }), couleur: s.couleur, rugosite: 0.9, double: true };
    }
    pieces[`short-${i + 1}`] = { g, m };
  }
  // ---------- chaussures (avec leurs chaussettes)
  for (const [i, s] of CHAUSSURES[sexe].entries()) pieces[`chaussures-${i + 1}`] = { g: G.simplifier(G.normales(await vetement(s.de)), s.tris), m: { ...matiere(s.de, s), rugosite: 0.6 } };
  // ---------- combinaison de froid
  const combi = combinaison(corps0, os, COMBI[sexe], ktx, sharp);
  pieces.combinaison = { g: combi.g, m: combi.m };

  // ---------- parties cachées : inutile de les dessiner
  // (les couches restantes sont départagées dans le jeu par une priorité de profondeur, voir avatar.ts)
  const lH = [1, 2, 3].map((i) => 'haut-' + i), lB = [1, 2, 3].flatMap((i) => ['bas-' + i, 'short-' + i]), lC = [1, 2, 3].map((i) => 'chaussures-' + i);
  const dansLeBas = (n) => !!TENUES[sexe][n.at(-1) - 1].haut.rentre;
  const BITS = [...lH, ...[1, 2, 3].map((i) => 'bas-' + i), ...[1, 2, 3].map((i) => 'short-' + i), ...lC, 'combinaison'];
  const masque = (g, dessus, marge, sur) => { const m = new Uint32Array(G.nb(g)); for (const d of dessus) { const c = G.couverts(g, pieces[d].g, { marge, sur: sur?.(d) }); const b = 1 << BITS.indexOf(d); c.forEach((v, i) => { if (v) m[i] |= b; }); } return m; };
  for (const p of Object.values(pieces)) G.normales(p.g);
  for (const n of lB) pieces[n].masque = masque(pieces[n].g, lH.filter((h) => !dansLeBas(h)), 0.012);
  for (const n of lH.filter(dansLeBas)) pieces[n].masque = masque(pieces[n].g, lB, 0.008);
  for (const n of lC) pieces[n].masque = masque(pieces[n].g, lB.filter((q) => q.startsWith('bas')), 0.012);

  // ---------- corps : tête, mains et peau visible, puis visage (yeux, sourcils, cils)
  const visage = squelette.findIndex((b) => b.nom === 'Head'), cou = os('Neck').y;
  const tete = G.simplifier(G.garder(corps0, (_, a, b, c) => [a, b, c].every((v) => corps0.pos[v * 3 + 1] > cou)), 5200, 0.01), reste = G.simplifier(G.garder(corps0, (_, a, b, c) => ![a, b, c].every((v) => corps0.pos[v * 3 + 1] > cou)), 6200, 0.012);
  const corps = G.normales(G.fusionner(tete, reste));
  const origine = [...tete.origine, ...reste.origine];
  // clignement : déplacement des paupières
  const cible = (mesh, noms, o) => { const d = new Float32Array(o.length * 3); for (const n of noms) { const i = mesh.morphTargetDictionary[n], a = mesh.geometry.morphAttributes.position[i].array; o.forEach((v, q) => { for (let k = 0; k < 3; k++) d[q * 3 + k] += a[v * 3 + k] * e.v; }); } return d; };
  const cl = ['eyeBlinkLeft', 'eyeBlinkRight'], so = ['mouthSmileLeft', 'mouthSmileRight'].filter((n) => n in nu.par.body.morphTargetDictionary);
  const sourire = so.length ? so : Object.keys(nu.par.body.morphTargetDictionary).filter((n) => /smile/i.test(n));
  const cs = cible(nu.par.body, sourire, origine);
  for (let i = 0; i < corps.pos.length; i++) corps.pos[i] += cs[i] * 0.4;
  const yeux = G.simplifier(G.normales(nu.prendre('eyes-high-poly')), 900), so2 = nu.prendre('eyebrows-' + reglage.eyebrows), ci = nu.prendre('eyelashes-' + reglage.eyelashes);
  const loger = (g, x, y, l, h) => { for (let i = 0; i < G.nb(g); i++) { g.uv[i * 2] = x + THREE.MathUtils.clamp(g.uv[i * 2], 0, 1) * l; g.uv[i * 2 + 1] = y + THREE.MathUtils.clamp(g.uv[i * 2 + 1], 0, 1) * h; } return g; };
  const nY = G.nb(yeux), nS = G.nb(so2);
  const face = G.fusionner(loger(yeux, 0, 0, 0.5, 1), loger(so2, 0.5, 0, 0.5, 0.5), loger(ci, 0.5, 0.5, 0.5, 0.5));
  G.normales(face);
  const cCils = cible(nu.par['eyelashes-' + reglage.eyelashes], cl, [...Array(G.nb(ci)).keys()]), cF = new Float32Array(face.pos.length);
  cF.set(cCils, (nY + nS) * 3);
  const atlas = async () => {
    const T = `${H}/assets/human/`, oeil = await sharp(`${T}eyes/${reglage.eyes}.webp`).resize(512, 512).ensureAlpha().png().toBuffer();
    const poil = async (n, noir) => { const { data, info } = await sharp(`${T}textures/${n}.webp`).resize(512, 256, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); for (let i = 0; i < data.length; i += 4) { data[i] = noir[0]; data[i + 1] = noir[1]; data[i + 2] = noir[2]; } return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer(); };
    return sharp({ create: { width: 1024, height: 512, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: oeil, left: 0, top: 0 }, { input: await poil('eyebrows-' + reglage.eyebrows, [26, 17, 12]), left: 512, top: 0 }, { input: await poil('eyelashes-' + reglage.eyelashes, [10, 7, 6]), left: 512, top: 256 }]);
  };

  // ---------- gestes recalés, pieds au sol
  const clips = GESTES.map((r) => {
    const c = recaler(squelette, libs, r);
    const io2 = ['LeftToeBase', 'RightToeBase'].map((n) => [os.indice(n), os(n).y]);
    const bas = c.temps.map((_, i) => { const { p } = osMonde(squelette, c, i); return Math.min(...io2.map(([j, y]) => p[j].y - y)); });
    // appui permanent : image par image ; marche et course : décalage constant
    c.hanches.forEach((h, i) => (h.y -= r.serre || r.nom === 'assis' ? bas[i] : Math.min(...bas)));
    return c;
  });

  // zones déclarées cachées par les auteurs des vêtements (sommets MakeHuman), quand la pièce est entière
  const mh = nu.a.mh, cachesPar = (de) => { const l = [], z = fiche('clothes', de).deleteVerts ?? []; mh.forEach((o, i) => { if (z.some(([a, b]) => o >= a && o <= b)) l.push(i); }); return l; };
  const auteur = (d) => {
    const [sorte, i] = [d.slice(0, -2), d.at(-1) - 1], de = sorte === 'haut' ? TENUES[sexe][i].haut.de : sorte === 'bas' ? TENUES[sexe][i].bas.de : sorte === 'chaussures' ? CHAUSSURES[sexe][i].de : SHORTS[sexe][i].tel ? SHORTS[sexe][i].de : null;
    if (!de) return null;
    const l = new Set(cachesPar(de));
    return new Set(origine.flatMap((o, v) => (l.has(o) ? [v] : [])));
  };
  const M = masque(corps, BITS.filter((b) => b !== 'combinaison'), undefined, auteur);
  for (let v = 0; v < M.length; v++) if (combi.couvre(corps.pos[v * 3 + 1], corps.pos[v * 3 + 2])) M[v] |= 1 << BITS.indexOf('combinaison');
  await ecrire(`${SORTIE}/${sexe}/corps.glb`, [
    { nom: 'corps', g: corps, masque: M, rugosite: 0.52, cibles: { cligner: cible(nu.par.body, cl, origine) } },
    { nom: 'visage', g: face, rugosite: 0.25, alpha: 'BLEND', carte: () => ktx('visage' + sexe, atlas), cibles: { cligner: cF } },
  ], { clips, squelette });
  for (const [n, p] of Object.entries(pieces)) await ecrire(`${SORTIE}/${sexe}/${n}.glb`, [{ nom: n, g: p.g, masque: p.masque, ...p.m }]);
  for (const [i, c] of CHEVEUX[sexe].entries()) {
    const g = G.simplifier((await habiller([], c.de)).prendre('hair-' + c.de), c.tris, 0.03, 0.2, true), bitC = 1 << BITS.indexOf('combinaison');
    // avec la combinaison, les cheveux longs rentrent dans le col
    const masqueC = Uint32Array.from({ length: G.nb(g) }, (_, v) => (g.pos[v * 3 + 1] < os('Neck').y + 0.03 ? bitC : 0));
    await ecrire(`${SORTIE}/${sexe}/cheveux-${i + 1}.glb`, [{ nom: `cheveux-${i + 1}`, g, masque: masqueC, ...matiere(c.de, c, 'hair'), rugosite: 0.78, alpha: 'MASK', seuil: c.seuil ?? 0.42 }]);
  }
  for (const p of SEULEMENT.length && !SEULEMENT.includes('peau') ? [] : PEAUX) {
    const f = `${SORTIE}/${sexe}/peau-${p.id}.${RAPIDE ? 'webp' : 'ktx2'}`;
    fs.writeFileSync(f, await ktx('peau' + sexe + p.id, async () => sharp(`${H}/assets/human/skins/${p.source}_${sexe === 'femme' ? 'female' : 'male'}_2k.webp`).removeAlpha().linear(p.gain, p.gain > 1 ? 6 : 0), { qualite: 215 }));
    console.log('  ' + path.basename(f).padEnd(26), (fs.statSync(f).size / 1024) | 0, 'Ko');
  }
}
