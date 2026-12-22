/** Petite boîte à outils de géométrie pour la fabrication de la maison. */
import { readFileSync } from 'node:fs';
import { NodeIO, type Primitive } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { MATERIALS } from '../src/world/materials-data.ts';

export type Part = { mat: string; geo: THREE.BufferGeometry; noShadow?: boolean };
export type Quad = { mat: string; o: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; density: number; uvFit?: boolean };
export const parts: Part[] = [];
export const quads: Quad[] = [];
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

type Axis = 'x' | 'y' | 'z';
/** Dépliage « boîte » en mètres ; `grain` = axe du fil du bois. */
export function worldUV(g: THREE.BufferGeometry, scale: number, grain: Axis = 'y', offset = 0) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  const axes: Axis[] = ['x', 'y', 'z'];
  const get = (i: number, a: Axis) => (a === 'x' ? p.getX(i) : a === 'y' ? p.getY(i) : p.getZ(i));
  for (let i = 0; i < p.count; i++) {
    const [ax, ay, az] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    const drop: Axis = ax >= ay && ax >= az ? 'x' : ay >= az ? 'y' : 'z';
    let [a, b] = axes.filter((k) => k !== drop);
    if (a === grain) [a, b] = [b, a];
    uv[i * 2] = get(i, a) / scale + offset;
    uv[i * 2 + 1] = get(i, b) / scale + offset * 1.7;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

export type PutOpts = { grain?: Axis; color?: number; m?: THREE.Matrix4; keepUV?: boolean; noShadow?: boolean; offset?: number };
export function put(mat: string, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, opts: PutOpts = {}) {
  let g = geo;
  if (opts.m) g.applyMatrix4(opts.m);
  g.translate(x, y, z);
  if (!g.index) g = indexed(g);
  if (!MATERIALS[mat]) throw new Error(`Matériau inconnu ${mat}`);
  if (!opts.keepUV) worldUV(g, MATERIALS[mat].scale ?? 1, opts.grain, opts.offset ?? 0);
  if (MATERIALS[mat].vcolor) {
    const c = new THREE.Color(opts.color ?? 0xffffff);
    const a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }
  parts.push({ mat, geo: g, noShadow: opts.noShadow });
  return g;
}
export function indexed(g: THREE.BufferGeometry) {
  const n = g.attributes.position.count;
  const map = new Map<string, number>();
  const idx: number[] = [];
  const keep: number[] = [];
  const at = Object.keys(g.attributes);
  for (let i = 0; i < n; i++) {
    const k = at.map((a) => Array.from({ length: g.attributes[a].itemSize }, (_, c) => g.attributes[a].array[i * g.attributes[a].itemSize + c].toFixed(5)).join()).join('|');
    let j = map.get(k);
    if (j === undefined) { j = keep.length; keep.push(i); map.set(k, j); }
    idx.push(j);
  }
  const o = new THREE.BufferGeometry();
  for (const a of at) {
    const s = g.attributes[a].itemSize;
    const arr = new Float32Array(keep.length * s);
    keep.forEach((i, j) => { for (let c = 0; c < s; c++) arr[j * s + c] = g.attributes[a].array[i * s + c]; });
    o.setAttribute(a, new THREE.BufferAttribute(arr, s));
  }
  o.setIndex(idx);
  return o;
}

/** Boîte définie par ses bornes, subdivisée pour recevoir la lumière précalculée. */
export function slab(mat: string, b: [number, number, number, number, number, number], opts: PutOpts & { seg?: number; bevel?: number } = {}) {
  const [x0, x1, y0, y1, z0, z1] = b;
  const [w, h, d] = [x1 - x0, y1 - y0, z1 - z0];
  const s = opts.seg ?? 0.5;
  const n = (l: number) => Math.max(1, Math.round(l / s));
  let g: THREE.BufferGeometry;
  if (opts.bevel) {
    g = new RoundedBoxGeometry(w, h, d, opts.bevel >= 0.02 ? 2 : 1, Math.min(opts.bevel, w / 2.01, h / 2.01, d / 2.01));
    if (Math.max(w, h, d) > s * 1.6) {
      // allonge les faces sans perdre l'arrondi : coupe le long du grand axe
      g = splitLong(g, w >= h && w >= d ? 0 : h >= d ? 1 : 2, n(Math.max(w, h, d)));
    }
  } else g = new THREE.BoxGeometry(w, h, d, n(w), n(h), n(d));
  return put(mat, g, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, opts);
}
function splitLong(g: THREE.BufferGeometry, axis: number, n: number) {
  const src = g.index ? g.toNonIndexed() : g;
  const box = new THREE.Box3().setFromBufferAttribute(src.attributes.position as THREE.BufferAttribute);
  const lo = box.min.getComponent(axis), hi = box.max.getComponent(axis);
  type Vtx = { p: THREE.Vector3; n: THREE.Vector3 };
  let tris: Vtx[][] = [];
  for (let i = 0; i < src.attributes.position.count; i += 3) {
    tris.push([0, 1, 2].map((k) => ({ p: V(0, 0, 0).fromBufferAttribute(src.attributes.position, i + k), n: V(0, 0, 0).fromBufferAttribute(src.attributes.normal, i + k) })));
  }
  for (let k = 1; k < n; k++) {
    const c = lo + ((hi - lo) * k) / n;
    const next: Vtx[][] = [];
    for (const t of tris) {
      const s = t.map((q) => q.p.getComponent(axis) - c);
      if (Math.min(...s) > -1e-5 || Math.max(...s) < 1e-5) { next.push(t); continue; }
      const side = [[], []] as Vtx[][];
      for (let e = 0; e < 3; e++) {
        const a = t[e], b = t[(e + 1) % 3], sa = s[e], sb = s[(e + 1) % 3];
        if (sa >= 0) side[0].push(a);
        if (sa <= 0) side[1].push(a);
        if (sa * sb < 0) {
          const f = sa / (sa - sb);
          const m = { p: a.p.clone().lerp(b.p, f), n: a.n.clone().lerp(b.n, f).normalize() };
          side[0].push(m); side[1].push(m);
        }
      }
      for (const poly of side) for (let e = 1; e + 1 < poly.length; e++) next.push([poly[0], poly[e], poly[e + 1]]);
    }
    tris = next;
  }
  const P: number[] = [], N: number[] = [];
  for (const t of tris) for (const q of t) { P.push(q.p.x, q.p.y, q.p.z); N.push(q.n.x, q.n.y, q.n.z); }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return o;
}
export const cyl = (r0: number, r1: number, h: number, seg = 12, open = false, hs = 1) => new THREE.CylinderGeometry(r1, r0, h, seg, hs, open);

/** Grand panneau plan éclairé par la carte de lumière. */
export const wall = (mat: string, o: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, density = 16, uvFit = false) =>
  quads.push({ mat, o, u, v, density, uvFit });

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
await MeshoptSimplifier.ready;

export type ModelOpts = {
  m: THREE.Matrix4;
  mats: Record<string, string | null>;
  /** triangles conservés, par matériau d'arrivée */
  budget?: number;
  err?: number;
  skip?: (name: string, matName: string) => boolean;
  color?: number;
  /** recentre le modèle : centre X/Z (et Y si centerY), sinon base posée à y */
  at?: { x: number; y: number; z: number; centerY?: boolean };
};
/** Importe un modèle glTF, l'allège, le pose et le range par matériau. */
export async function model(file: string, o: ModelOpts) {
  const doc = await io.readAsJSON(file).then((j) => io.readJSON(j));
  const list: { mat: string; prim: Primitive; world: THREE.Matrix4 }[] = [];
  let total = 0;
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const world = new THREE.Matrix4().fromArray(node.getWorldMatrix());
    for (const prim of mesh.listPrimitives()) {
      const mn = prim.getMaterial()?.getName() ?? '';
      if (o.skip?.(node.getName() || mesh.getName(), mn)) continue;
      const mat = o.mats[mn];
      if (mat === null) continue;
      if (mat === undefined) throw new Error(`${file} : matériau « ${mn} » non prévu`);
      total += prim.getIndices()!.getCount() / 3;
      list.push({ mat, prim, world });
    }
  }
  const first = parts.length;
  const ratio = o.budget ? Math.min(1, o.budget / total) : 1;
  for (const { mat, prim, world } of list) {
    const pos = Float32Array.from(prim.getAttribute('POSITION')!.getArray()!);
    const nor = prim.getAttribute('NORMAL')!.getArray()!;
    const uv = prim.getAttribute('TEXCOORD_0')!.getArray()!;
    let idx = Uint32Array.from(prim.getIndices()!.getArray()!);
    if (ratio < 1) {
      const attr = new Float32Array((pos.length / 3) * 5);
      for (let i = 0; i < pos.length / 3; i++) attr.set([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], uv[i * 2] * 2, uv[i * 2 + 1] * 2], i * 5);
      const target = Math.min(idx.length / 3, Math.max(12, Math.floor((idx.length / 3) * ratio))) * 3;
      const [r] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, attr, 5, [0.35, 0.35, 0.35, 0.6, 0.6], null, target, o.err ?? 0.03, ['Prune']);
      idx = r as Uint32Array<ArrayBuffer>;
      if (idx.length > target * 1.7) {
        const [s] = MeshoptSimplifier.simplifySloppy(idx, pos, 3, null, target, 0.05);
        if (s.length) idx = s as Uint32Array<ArrayBuffer>;
      }
    }
    const remap = new Map<number, number>();
    const I: number[] = [], P: number[] = [], N: number[] = [], U: number[] = [];
    for (const i of idx) {
      let j = remap.get(i);
      if (j === undefined) {
        j = remap.size;
        remap.set(i, j);
        P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
        N.push(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]);
        U.push(uv[i * 2], uv[i * 2 + 1]);
      }
      I.push(j);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    put(mat, g, 0, 0, 0, { m: o.m.clone().multiply(world), keepUV: true, color: o.color });
  }
  if (o.at) {
    const box = new THREE.Box3();
    for (const p of parts.slice(first)) box.union(new THREE.Box3().setFromBufferAttribute(p.geo.attributes.position as THREE.BufferAttribute));
    const c = box.getCenter(V(0, 0, 0));
    for (const p of parts.slice(first)) p.geo.translate(o.at.x - c.x, o.at.y - (o.at.centerY ? c.y : box.min.y), o.at.z - c.z);
  }
}
export const compose = (x: number, y: number, z: number, ry = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), V(sx, sy, sz));
export const readJson = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
