/**
 * Construit media/house.glb (décor fixe, Meshopt) et media/light.webp
 * (lumière indirecte + occlusion ambiante précalculées). Aucun fichier à télécharger.
 *   npm run assets:house            — complet
 *   npm run assets:house -- --fast  — aperçu rapide (peu de rayons)
 */
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { Worker } from 'node:worker_threads';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, quantize } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BAY, DOOR, FIREPLACE, KITCHEN, OPENING, SALON, TREE } from '../src/world/layout.ts';
import { BAKE_MAX } from '../src/world/lighting-data.ts';
import { MATERIALS } from '../src/world/materials-data.ts';
import { C, furnish } from './furniture.ts';
import { cyl, parts, put, quads, rng, slab, V, wall } from './geo.ts';

const FAST = process.argv.includes('--fast');
const OUT = new URL('../../media/', import.meta.url).pathname;
const { x0, x1, z0, z1, h } = SALON, K = KITCHEN;

/* ------------------------------------------------- sols, plafonds et murs */
wall('carpet', V(x0, 0, z1), V(x1 - x0, 0, 0), V(0, 0, z0 - z1), 20);
wall('tile', V(x1, 0, OPENING.z1), V(0.25, 0, 0), V(0, 0, -3), 20);
wall('tile', V(K.x0, 0, K.z1), V(K.x1 - K.x0, 0, 0), V(0, 0, K.z0 - K.z1), 18);
wall('wall', V(x0, h, z0), V(x1 - x0, 0, 0), V(0, 0, z1 - z0), 10);
wall('wall', V(K.x0, K.h, K.z0), V(K.x1 - K.x0, 0, 0), V(0, 0, K.z1 - K.z0), 10);
/** mur vertical : départ (x,z), direction u, plage de hauteur */
const up = (x: number, z: number, ux: number, uz: number, ya: number, yb: number, d = 16) => wall('wall', V(x, ya, z), V(ux, 0, uz), V(0, yb - ya, 0), d);
// nord (normale +Z : u vers +X), puis tableaux et linteau de la baie
up(x0, z0, BAY.x0 - x0, 0, 0, h);
up(BAY.x1, z0, x1 - BAY.x1, 0, 0, h);
up(BAY.x0, z0, BAY.x1 - BAY.x0, 0, BAY.h, h);
up(BAY.x0, z0 - 0.25, 0, 0.25, 0, BAY.h);
up(BAY.x1, z0, 0, -0.25, 0, BAY.h);
wall('wall', V(BAY.x0, BAY.h, z0 - 0.25), V(BAY.x1 - BAY.x0, 0, 0), V(0, 0, 0.25), 16);
wall('wall', V(BAY.x0, 0.004, z0), V(BAY.x1 - BAY.x0, 0, 0), V(0, 0, -0.25), 16);
// ouest (normale +X : u vers -Z)
const fz0 = FIREPLACE.z - FIREPLACE.w / 2, fz1 = FIREPLACE.z + FIREPLACE.w / 2;
up(x0, z1, 0, fz1 - z1, 0, h);
up(x0, fz0, 0, z0 - fz0, 0, h);
// sud (normale -Z : u vers -X)
const dx0 = DOOR.x - DOOR.w / 2, dx1 = DOOR.x + DOOR.w / 2;
up(x1, z1, dx1 - x1, 0, 0, h);
up(dx0, z1, x0 - dx0, 0, 0, h);
up(dx1, z1, -DOOR.w, 0, DOOR.h, h);
// est (normale -X : u vers +Z), et épaisseur de l'ouverture
up(x1, z0, 0, OPENING.z0 - z0, 0, h);
up(x1, OPENING.z1, 0, z1 - OPENING.z1, 0, h);
up(x1, OPENING.z0, 0, 3, OPENING.h, h);
up(x1, OPENING.z0, 0.25, 0, 0, OPENING.h);
up(x1 + 0.25, OPENING.z1, -0.25, 0, 0, OPENING.h);
wall('wall', V(x1, OPENING.h, OPENING.z0), V(0.25, 0, 0), V(0, 0, 3), 16);
// cuisine
up(K.x0, K.z0, K.x1 - K.x0, 0, 0, K.h);
up(K.x1, K.z0, 0, K.z1 - K.z0, 0, K.h);
up(K.x1, K.z1, K.x0 - K.x1, 0, 0, K.h);
up(K.x0, OPENING.z0, 0, K.z0 - OPENING.z0, 0, K.h);
up(K.x0, K.z1, 0, OPENING.z1 - K.z1, 0, K.h);
up(K.x0, OPENING.z1, 0, -3, OPENING.h, K.h);

/* --------------------------------------------- cheminée blanche, foyer vitré */
{
  const bx = x0 + FIREPLACE.breast, H = FIREPLACE.hearth;
  up(bx, fz1, 0, -FIREPLACE.w, H.y1, h);
  up(bx, fz1, 0, -FIREPLACE.w, 0, H.y0, 20);
  up(bx, fz1, 0, H.z1 - fz1, H.y0, H.y1, 20);
  up(bx, H.z0, 0, fz0 - H.z0, H.y0, H.y1, 20);
  up(bx, fz0, -FIREPLACE.breast, 0, 0, h);
  up(x0, fz1, FIREPLACE.breast, 0, 0, h);
  // foyer sombre : le feu y ressort ; liseré noir fin autour de la vitre
  const D = 0x2a2233, b = x0 + 0.08, o = { color: D, seg: 0.3 };
  slab('paint', [b - 0.02, b, H.y0, H.y1, H.z0, H.z1], o);
  slab('paint', [b, bx - 0.005, H.y0 - 0.02, H.y0, H.z0, H.z1], o); slab('paint', [b, bx - 0.005, H.y1, H.y1 + 0.02, H.z0, H.z1], o);
  for (const [p, q] of [[H.z0 - 0.02, H.z0], [H.z1, H.z1 + 0.02]]) slab('paint', [b, bx - 0.005, H.y0, H.y1, p, q], o);
  const t = 0.018, r = { color: C.ink, seg: 0.6 };
  slab('paint', [bx - 0.004, bx + 0.008, H.y0 - t, H.y0, H.z0 - t, H.z1 + t], r); slab('paint', [bx - 0.004, bx + 0.008, H.y1, H.y1 + t, H.z0 - t, H.z1 + t], r);
  for (const [p, q] of [[H.z0 - t, H.z0], [H.z1, H.z1 + t]]) slab('paint', [bx - 0.004, bx + 0.008, H.y0, H.y1, p, q], r);
  // lit de galets clairs et deux bûches de céramique
  const R = rng(7);
  for (let i = 0; i < 46; i++) { const s = 0.022 + R() * 0.018; put('paint', new THREE.SphereGeometry(s, 10, 7).scale(1.2, 0.7, 1), b + 0.05 + R() * 0.3, H.y0 + s * 0.6, H.z0 + 0.05 + R() * (H.z1 - H.z0 - 0.1), { color: [0xe9e6f2, 0xcfc9dd, 0xf7f3ee][i % 3] }); }
  for (const [z, a] of [[0.62, 0.1], [1.3, -0.12]]) put('paint', cyl(0.04, 0.035, 0.62, 12), b + 0.2, H.y0 + 0.07, z, { color: 0xd9c7b8, m: new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.PI / 2 + 0.03, 0, a, 'YXZ')) });
  // banc blanc, souligné d'un trait de lumière
  slab('gloss', [x0, x0 + FIREPLACE.d, FIREPLACE.bench - 0.05, FIREPLACE.bench, fz0 - 0.0, fz1 + 0.0], { color: C.white, bevel: 0.008, seg: 0.2 });
  slab('glow', [bx, bx + 0.06, FIREPLACE.bench - 0.062, FIREPLACE.bench - 0.05, fz0 + 0.04, fz1 - 0.04], { color: 0xffb8d6, noShadow: true });
}
/* ------------------------------------------------- plinthes et ouverture */
const run = (axis: 'x' | 'z', a: number, b: number, at: number, dir: number) => {
  const [lo, hi] = [Math.min(a, b), Math.max(a, b)], [p, q] = [Math.min(at, at + dir * 0.014), Math.max(at, at + dir * 0.014)];
  slab('paint', axis === 'x' ? [lo, hi, 0, 0.09, p, q] : [p, q, 0, 0.09, lo, hi], { color: C.white, seg: 0.4 });
};
run('x', x0, BAY.x0, z0, 1); run('x', BAY.x1, x1, z0, 1);
run('z', fz1, z1, x0, 1); run('z', z0, fz0, x0, 1);
run('x', x0, dx0 - 0.07, z1, -1); run('x', dx1 + 0.07, x1, z1, -1);
run('z', z0, OPENING.z0, x1, -1); run('z', OPENING.z1, z1, x1, -1);
run('x', K.x0, 9.4, K.z0, 1); run('x', K.x0, 9.3, K.z1, -1);
// cadre bleu très fin autour de l'ouverture vers la cuisine
for (const z of [OPENING.z0 - 0.03, OPENING.z1 - 0.012]) slab('paint', [x1 - 0.012, x1 + 0.262, 0, OPENING.h + 0.03, z, z + 0.042], { color: C.blue, seg: 0.4 });
slab('paint', [x1 - 0.012, x1 + 0.262, OPENING.h - 0.012, OPENING.h + 0.03, OPENING.z0, OPENING.z1], { color: C.blue, seg: 0.4 });

furnish();

/* =================================================================== calcul */
// 1. atlas de la carte de lumière
const AW = 1024, AH = 512, PAD = 2;
type Chart = { q: (typeof quads)[number]; w: number; h: number; x: number; y: number };
const charts: Chart[] = quads.map((q) => ({ q, w: Math.max(3, Math.round(q.u.length() * q.density)), h: Math.max(3, Math.round(q.v.length() * q.density)), x: 0, y: 0 }));
{
  let x = PAD, y = PAD, row = 0;
  for (const c of [...charts].sort((a, b) => b.h - a.h)) {
    if (x + c.w + PAD > AW) { x = PAD; y += row + PAD * 2; row = 0; }
    c.x = x; c.y = y; x += c.w + PAD * 2; row = Math.max(row, c.h);
    if (y + c.h + PAD > AH) throw new Error('Atlas de lumière trop petit');
  }
  console.log(`Atlas : ${y + row}/${AH} lignes`);
}
// 2. géométries des grands panneaux
type Shell = { mat: string; geo: THREE.BufferGeometry };
const shells: Shell[] = charts.map((c) => {
  const { q } = c;
  const n = q.u.clone().cross(q.v).normalize();
  const P: number[] = [], N: number[] = [], L: number[] = [];
  for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const p = q.o.clone().addScaledVector(q.u, a).addScaledVector(q.v, b);
    P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z);
    L.push((c.x + 0.5 + a * (c.w - 1)) / AW, (c.y + 0.5 + b * (c.h - 1)) / AH);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv1', new THREE.Float32BufferAttribute(L, 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return { mat: q.mat, geo: g };
});
// 3. soupe de triangles pour le lancer de rayons
const tri: number[] = [], alb: number[] = [];
const feed = (mat: string, g: THREE.BufferGeometry) => {
  const def = MATERIALS[mat];
  if (def.glow) return;
  const p = g.attributes.position, c = g.attributes.color, I = g.index!;
  for (let i = 0; i < I.count; i += 3) {
    for (let k = 0; k < 3; k++) { const j = I.getX(i + k); tri.push(p.getX(j), p.getY(j), p.getZ(j)); }
    const j = I.getX(i);
    alb.push(...(c && def.vcolor ? [c.getX(j), c.getY(j), c.getZ(j)] : def.alb));
  }
};
shells.forEach((s) => feed(s.mat, s.geo));
parts.forEach((p) => feed(p.mat, p.geo));
// silhouette du sapin et des murs extérieurs (occultation seulement)
for (let i = 0; i < 7; i++) {
  const y = 0.75 + i * 0.5, r = (1.1 * (4.2 - y)) / 3.5;
  const g = new THREE.ConeGeometry(r, 0.7, 14, 1, true).translate(TREE.x, y + 0.2, TREE.z);
  const p = g.attributes.position, I = g.index!;
  for (let k = 0; k < I.count; k++) tri.push(p.getX(I.getX(k)), p.getY(I.getX(k)), p.getZ(I.getX(k)));
  for (let k = 0; k < I.count / 3; k++) alb.push(0.05, 0.09, 0.03);
}
// 4. échantillons
const pos: number[] = [], nrm: number[] = [];
const texels: number[] = [];
for (const c of charts) {
  const n = c.q.u.clone().cross(c.q.v).normalize();
  for (let j = 0; j < c.h; j++) for (let i = 0; i < c.w; i++) {
    const a = Math.min(0.998, Math.max(0.002, i / (c.w - 1))), b = Math.min(0.998, Math.max(0.002, j / (c.h - 1)));
    const p = c.q.o.clone().addScaledVector(c.q.u, a).addScaledVector(c.q.v, b);
    pos.push(p.x, p.y, p.z); nrm.push(n.x, n.y, n.z);
    texels.push((c.y + j) * AW + c.x + i);
  }
}
const nTexel = texels.length;
const byMat = new Map<string, THREE.BufferGeometry[]>();
for (const p of parts) {
  const k = p.noShadow || MATERIALS[p.mat].glow ? `${p.mat}~` : p.mat;
  byMat.set(k, [...(byMat.get(k) ?? []), p.geo]);
}
const merged = [...byMat].map(([k, list]) => ({ key: k, mat: k.replace('~', ''), geo: mergeGeometries(list)!, first: 0 }));
for (const m of merged) {
  m.first = pos.length / 3;
  const p = m.geo.attributes.position, n = m.geo.attributes.normal;
  for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nrm.push(n.getX(i), n.getY(i), n.getZ(i)); }
}
const count = pos.length / 3;
console.log(`${tri.length / 9} triangles, ${nTexel} points de carte, ${count - nTexel} sommets`);

const share = (a: number[]) => { const s = new SharedArrayBuffer(a.length * 4); new Float32Array(s).set(a); return s; };
const sTri = share(tri), sAlb = share(alb), sPos = share(pos), sNrm = share(nrm);
const sOut = new SharedArrayBuffer(count * 16);
const cursor = new SharedArrayBuffer(8);
const threads = Math.max(1, cpus().length);
const t0 = Date.now();
await Promise.all(Array.from({ length: threads }, () => new Promise<void>((ok, ko) => {
  const w = new Worker(new URL('./bake-worker.ts', import.meta.url), { workerData: { sTri, sAlb, sPos, sNrm, sOut, cursor, count, nTexel, rays: FAST ? [12, 8] : [100, 49] } });
  w.on('error', ko); w.on('exit', () => ok());
  w.on('message', (m) => console.log(m));
})));
console.log(`Lumière calculée en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
const E = new Float32Array(sOut);

// 5. carte : lissage par panneau, débordement, écriture
const A = new Float32Array(AW * AH * 4).fill(-1);
for (let i = 0; i < nTexel; i++) A.set(E.subarray(i * 4, i * 4 + 4), texels[i] * 4);
// points isolés : ramenés à la médiane de leur voisinage
for (const c of charts) {
  const src = A.slice();
  for (let j = 0; j < c.h; j++) for (let i = 0; i < c.w; i++) for (let k = 0; k < 4; k++) {
    const at = ((c.y + j) * AW + c.x + i) * 4 + k, near: number[] = [];
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && i + a >= 0 && i + a < c.w && j + b >= 0 && j + b < c.h) near.push(src[at + (b * AW + a) * 4]);
    near.sort((p, q) => p - q);
    A[at] = Math.min(src[at], (near[near.length >> 1] ?? src[at]) * 1.25 + 0.02);
  }
}
const B = A.slice();
for (let pass = 0; pass < 2; pass++) {
  const src = pass ? B.slice() : A;
  for (const c of charts) for (let j = 0; j < c.h; j++) for (let i = 0; i < c.w; i++) {
    const at = ((c.y + j) * AW + c.x + i) * 4;
    for (let k = 0; k < 4; k++) {
      let s = 0, w = 0;
      const ref = src[at + k];
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
        if (i + a < 0 || i + a >= c.w || j + b < 0 || j + b >= c.h) continue;
        const v = src[at + (b * AW + a) * 4 + k];
        const e = Math.exp(-(a * a + b * b) / 3 - ((Math.sqrt(v) - Math.sqrt(ref)) / 0.16) ** 2);
        s += v * e; w += e;
      }
      B[at + k] = s / w;
    }
  }
}
for (let n = 0; n < 4; n++) {
  const S = B.slice();
  for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) {
    const at = (y * AW + x) * 4;
    if (S[at] >= 0) continue;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [p, q] = [x + a, y + b];
      if (p < 0 || q < 0 || p >= AW || q >= AH || S[(q * AW + p) * 4] < 0) continue;
      for (let k = 0; k < 4; k++) B[at + k] = S[(q * AW + p) * 4 + k];
      break;
    }
  }
}
const enc = (v: number) => Math.round(255 * Math.min(1, Math.sqrt(Math.max(0, v) / BAKE_MAX)));
const encW = (v: number) => Math.round(255 * Math.min(1, Math.sqrt(Math.max(0, v) / Math.PI)));
const img = Buffer.alloc(AW * AH * 2 * 3);
for (let i = 0; i < AW * AH; i++) {
  img.set([enc(B[i * 4]), enc(B[i * 4 + 1]), enc(B[i * 4 + 2])], i * 3);
  const w = encW(B[i * 4 + 3]);
  img.set([w, w, w], (AW * AH + i) * 3);
}
await sharp(img, { raw: { width: AW, height: AH * 2, channels: 3 } }).webp({ lossless: true }).toFile(`${OUT}light.webp`);

// 6. écriture du GLB
const doc = new Document();
const buf = doc.createBuffer();
const scene = doc.createScene('house');
const emit = (name: string, mat: string, geo: THREE.BufferGeometry, light?: Uint8Array) => {
  const acc = (arr: Float32Array | Uint8Array | Uint32Array, type: 'VEC2' | 'VEC3' | 'VEC4' | 'SCALAR', norm = false) => doc.createAccessor().setArray(arr as never).setType(type).setNormalized(norm).setBuffer(buf);
  const prim = doc.createPrimitive().setIndices(acc(Uint32Array.from(geo.index!.array), 'SCALAR'))
    .setAttribute('POSITION', acc(geo.attributes.position.array as Float32Array, 'VEC3'))
    .setAttribute('NORMAL', acc(geo.attributes.normal.array as Float32Array, 'VEC3'))
    .setMaterial(doc.createMaterial(mat));
  if (geo.attributes.uv1) prim.setAttribute('TEXCOORD_1', acc(geo.attributes.uv1.array as Float32Array, 'VEC2'));
  if (light) prim.setAttribute('_LIGHT', acc(light, 'VEC4', true));
  if (MATERIALS[mat].vcolor) {
    const c = geo.attributes.color.array;
    const o = new Uint8Array((c.length / 3) * 4);
    for (let i = 0; i < c.length / 3; i++) o.set([Math.sqrt(c[i * 3]) * 255, Math.sqrt(c[i * 3 + 1]) * 255, Math.sqrt(c[i * 3 + 2]) * 255, 255], i * 4);
    prim.setAttribute('_TINT', acc(o, 'VEC4', true));
  }
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
};
let total = 0;
for (const m of merged) {
  const n = m.geo.attributes.position.count;
  const L = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const e = (m.first + i) * 4;
    L.set([enc(E[e]), enc(E[e + 1]), enc(E[e + 2]), encW(E[e + 3])], i * 4);
  }
  total += m.geo.index!.count / 3;
  console.log(`  ${m.key.padEnd(12)} ${String(m.geo.index!.count / 3).padStart(6)} tri`);
  emit(m.key, m.mat, m.geo, L);
}
const shellMat = new Map<string, THREE.BufferGeometry[]>();
for (const s of shells) shellMat.set(s.mat, [...(shellMat.get(s.mat) ?? []), s.geo]);
for (const [mat, list] of shellMat) emit(`shell_${mat}`, mat, mergeGeometries(list)!);
await MeshoptEncoder.ready;
await doc.transform(quantize({ quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 14 }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 14 }));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const glb = await io.writeBinary(doc);
writeFileSync(`${OUT}house.glb`, glb);
console.log(`house.glb : ${(glb.length / 1024).toFixed(0)} Ko, ${total} triangles`);
