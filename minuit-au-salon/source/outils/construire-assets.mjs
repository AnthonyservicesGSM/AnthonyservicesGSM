// Transforme les originaux en fichiers légers pour le web : simplification + Meshopt + KTX2.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { dedup, flatten, join, mergeDocuments, meshopt, prune, resample, simplify, unpartition, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { encodeToKTX2 } from 'ktx2-encoder';
import { MODELES, TEXTURES, HDRI } from './liste-assets.mjs';

const RAW = process.env.RAW ?? '.cache/raw';
const SORTIE = 'public/assets';
const seul = process.argv[2]; // textures | modeles | hdri | perso | rameaux
const faire = (n) => !seul || seul === n;
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const imageDecoder = async (b) => {
  const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};
const ktx = (png, { normale = false, couleur = true, qualite = 200 } = {}) =>
  encodeToKTX2(new Uint8Array(png), { isUASTC: false, qualityLevel: normale ? 255 : qualite, compressionLevel: 2, generateMipmap: true, isPerceptual: couleur, isSetKTX2SRGBTransferFunc: couleur, isNormalMap: false, imageDecoder });

if (faire('textures')) {
  for (const [nom, t] of Object.entries(TEXTURES))
    for (const c of t.canaux) {
      const src = `${RAW}/tex/${t.source}_${{ d: t.diff ?? 'diff', n: 'nor_gl', a: 'arm' }[c]}_2k.jpg`;
      for (const [dossier, taille] of [['1k', t.petit], ['2k', t.grand]]) {
        fs.mkdirSync(`${SORTIE}/textures/${dossier}`, { recursive: true });
        // flip : les textures KTX2 ne peuvent pas être retournées dans le navigateur.
        const png = await sharp(src).resize(taille, taille).flip().removeAlpha().png().toBuffer();
        const out = await ktx(png, { normale: c === 'n', couleur: c === 'd' });
        fs.writeFileSync(`${SORTIE}/textures/${dossier}/${nom}_${c}.ktx2`, out);
        console.log(dossier, nom, c, (out.length / 1024) | 0, 'Ko');
      }
    }
}

async function compresserTextures(doc, taille) {
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  for (const tex of doc.getRoot().listTextures()) {
    const slots = tex.listParents().filter((p) => p.propertyType === 'Material');
    const normale = slots.some((m) => m.getNormalTexture() === tex);
    const couleur = slots.some((m) => m.getBaseColorTexture() === tex || m.getEmissiveTexture() === tex);
    const alpha = couleur && slots.some((m) => m.getAlphaMode() !== 'OPAQUE');
    const [w] = tex.getSize();
    let img = sharp(tex.getImage()).resize(Math.min(w, normale || couleur ? taille : Math.max(256, taille / 2)), null);
    if (!alpha) img = img.removeAlpha();
    const out = await ktx(await img.png().toBuffer(), { normale, couleur, qualite: 180 });
    tex.setImage(out).setMimeType('image/ktx2').setURI('');
  }
}

if (faire('modeles')) {
  let tout = null;
  for (const [nom, m] of Object.entries(MODELES)) {
    const f = fs.readdirSync(`${RAW}/models/${nom}`).find((x) => x.endsWith('.gltf'));
    const doc = await io.read(`${RAW}/models/${nom}/${f}`);
    // Les matières « verre » ne sont pas transmissives ici (trop coûteux sur téléphone).
    for (const e of doc.getRoot().listExtensionsUsed()) if (/transmission|volume|ior|specular/i.test(e.extensionName)) e.dispose();
    await doc.transform(dedup(), flatten());
    if (!m.garderNoeuds) await doc.transform(join());
    await doc.transform(weld());
    const compter = () => doc.getRoot().listMeshes().flatMap((x) => x.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0);
    const avant = compter();
    if (avant > m.tris) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: m.tris / avant, error: 0.02 }));
    // livres : pages séparées que la simplification normale n'arrive pas à fusionner
    if (m.brut) {
      const brut = Object.create(MeshoptSimplifier, { simplify: { value: (i, p, pas, but, e) => MeshoptSimplifier.simplifySloppy(i, p, pas, ...(MeshoptSimplifier.simplifySloppy.length > 5 ? [null] : []), but, e) } });
      await doc.transform(simplify({ simplifier: brut, ratio: m.tris / compter(), error: 0.05 }));
    }
    await compresserTextures(doc, m.tex);
    const sc = doc.getRoot().listScenes()[0];
    const racine = doc.createNode('modele:' + nom);
    for (const n of sc.listChildren()) { sc.removeChild(n); racine.addChild(n); }
    sc.addChild(racine);
    const poids = doc.getRoot().listTextures().reduce((s, t) => s + t.getImage().length, 0);
    console.log(nom.padEnd(30), avant, '→', compter(), 'triangles, textures', (poids / 1024) | 0, 'Ko');
    if (!tout) tout = doc; else mergeDocuments(tout, doc);
  }
  const [s0, ...reste] = tout.getRoot().listScenes();
  for (const s of reste) { for (const n of s.listChildren()) s0.addChild(n); s.dispose(); }
  tout.getRoot().setDefaultScene(s0);
  await tout.transform(prune({ keepAttributes: false }), unpartition(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await io.write(`${SORTIE}/decor.glb`, tout);
  console.log('decor.glb', (fs.statSync(`${SORTIE}/decor.glb`).size / 1048576).toFixed(2), 'Mo');
}

if (faire('perso')) {
  const bin = path.resolve('node_modules/fbx2gltf/bin/Linux/FBX2glTF');
  execFileSync(bin, ['-b', '-i', `${RAW}/char/Smooth_Male_LongSleeve.fbx`, '-o', `${RAW}/char/perso`]);
  const doc = await io.read(`${RAW}/char/perso.glb`);
  const garder = { Man_Idle: 'repos', Man_Walk: 'marche', Man_Run: 'course', Man_Sitting: 'assis' };
  for (const a of doc.getRoot().listAnimations()) {
    const n = garder[a.getName().split('|').pop()];
    if (n) a.setName(n); else a.dispose();
  }
  await doc.transform(dedup(), resample(), prune(), unpartition(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await io.write(`${SORTIE}/personnage.glb`, doc);
  console.log('personnage.glb', (fs.statSync(`${SORTIE}/personnage.glb`).size / 1024) | 0, 'Ko');
}

if (faire('hdri')) {
  // Panorama réduit à 512×256 (suffisant pour des reflets flous) en RGBE non compressé.
  const { HDRLoader } = await import('three/addons/loaders/HDRLoader.js');
  const { FloatType } = await import('three');
  const buf = fs.readFileSync(`${RAW}/hdri/${HDRI.nom}.hdr`);
  const src = new HDRLoader().setDataType(FloatType).parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
  const W = 512, H = 256, k = src.width / W, out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = [0, 0, 0];
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) for (let q = 0; q < 3; q++) c[q] += src.data[((y * k + j) * src.width + x * k + i) * 4 + q] / (k * k);
    const m = Math.max(...c);
    if (m > 1e-32) { const e = Math.ceil(Math.log2(m)), s = 255.99 / 2 ** e; out.set([c[0] * s, c[1] * s, c[2] * s, e + 128], (y * W + x) * 4); }
  }
  fs.writeFileSync(`${SORTIE}/salon.hdr`, Buffer.concat([Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${H} +X ${W}\n`), out]));
  console.log('salon.hdr ok');
}

if (faire('rameaux')) {
  // Atlas de rameaux : on garde la zone des brins de sapin, l'alpha est déduit du fond noir.
  const d = `${RAW}/models/fir_sapling_medium/textures/fir_sapling_medium_twigs_`;
  const zone = { left: 184, top: 30, width: 800, height: 800 };
  const { data, info } = await sharp(d + 'diff_1k.jpg').extract(zone).resize(1024, 1024).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const rgba = Buffer.alloc(1024 * 1024 * 4);
  let moy = [0, 0, 0], n = 0;
  for (let i = 0; i < 1024 * 1024; i++) {
    const [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]], m = Math.max(r, g, b);
    const a = Math.min(255, Math.max(0, (m - 14) * 9));
    rgba.set([r, g, b, a], i * 4);
    if (a > 200) { moy[0] += r; moy[1] += g; moy[2] += b; n++; }
  }
  moy = moy.map((v) => v / n);
  for (let i = 0; i < 1024 * 1024; i++) { const a = rgba[i * 4 + 3] / 255; for (let c = 0; c < 3; c++) rgba[i * 4 + c] = rgba[i * 4 + c] * a + moy[c] * (1 - a); }
  const png = await sharp(rgba, { raw: { width: 1024, height: 1024, channels: 4 } }).png().toBuffer();
  fs.mkdirSync(`${SORTIE}/textures`, { recursive: true });
  await sharp(png).webp({ quality: 82, alphaQuality: 90 }).toFile(`${SORTIE}/textures/rameaux.webp`);
  await sharp(png).flatten({ background: '#fff' }).jpeg().toFile('/tmp/rameaux.jpg');
  console.log('rameaux ok', info.width);
}
