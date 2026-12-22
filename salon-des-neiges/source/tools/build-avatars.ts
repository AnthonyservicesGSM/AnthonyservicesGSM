/**
 * Fabrique media/avatar/ : femme.glb, homme.glb (corps, coiffures, vêtements,
 * animations) et leurs textures, à partir de ressources CC0.
 *   npm run assets:sources   (une fois)
 *   npm run assets:avatars   [--geo : sans refaire les textures]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { Document, NodeIO, type Node as GNode } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, resample } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { MeshBVH } from 'three-mesh-bvh';
import sharp from 'sharp';
import { encodeToKTX2 } from 'ktx2-encoder';
import * as THREE from 'three';
import { BONES, PARENT, MH, N, bodyPiece, heads, islands, item, morph, type BodyShape, type Piece } from './makehuman.ts';
import { HAIRS, HIDE_ORDER, SHOES, SHORTS, SKINS, TOPS, type Gender } from '../src/player/wardrobe.ts';

const OUT = new URL('../../media/avatar/', import.meta.url).pathname;
const CLIPS = `${process.env.SALON_SOURCES ?? '/tmp/salon-sources'}/mesh2motion-app/static/assets/human/`;
const GEO = process.argv.includes('--geo');
mkdirSync(OUT, { recursive: true });
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const bone = (n: string) => BONES.indexOf(n);

/* ------------------------------------------------------------- maillages */
/** Maillage simple : un sommet de rendu = une ligne ; `src` regroupe les sommets jumeaux (coutures). */
type Mesh = { p: number[]; uv: number[]; j: number[]; w: number[]; src: number[]; i: number[]; n?: Float32Array; hide?: number[]; c?: number[] };
function mesh(piece: Piece, index: ArrayLike<number> = piece.index): Mesh {
  const m: Mesh = { p: [], uv: [], j: [], w: [], src: [], i: [] }, map = new Map<number, number>();
  for (let k = 0; k < index.length; k++) {
    const v = index[k];
    let o = map.get(v);
    if (o === undefined) {
      map.set(v, (o = m.src.length));
      const s = piece.source[v];
      m.p.push(...piece.pos.subarray(s * 3, s * 3 + 3)); m.uv.push(piece.uv[v * 2], piece.uv[v * 2 + 1]);
      m.j.push(...piece.joints.subarray(s * 4, s * 4 + 4)); m.w.push(...piece.weights.subarray(s * 4, s * 4 + 4)); m.src.push(s);
    }
    m.i.push(o);
  }
  return m;
}
const count = (m: Mesh) => m.src.length;
const at = (m: Mesh, v: number) => V(m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]);
const put = (m: Mesh, v: number, p: THREE.Vector3) => { m.p[v * 3] = p.x; m.p[v * 3 + 1] = p.y; m.p[v * 3 + 2] = p.z; };
/** Normales lissées à travers les coutures. */
function normals(m: Mesh) {
  const acc = new Map<number, THREE.Vector3>();
  for (let t = 0; t < m.i.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at(m, m.i[t + k])), n = b.sub(a).cross(c.sub(a));
    for (let k = 0; k < 3; k++) { const s = m.src[m.i[t + k]]; if (!acc.has(s)) acc.set(s, V()); acc.get(s)!.add(n); }
  }
  const out = new Float32Array(m.p.length);
  for (let v = 0; v < count(m); v++) (acc.get(m.src[v]) ?? V(0, 1)).clone().normalize().toArray(out, v * 3);
  return (m.n = out);
}
/** Regroupe les sommets confondus d'un vêtement dont les coutures ne sont pas soudées. */
function weld(m: Mesh, eps = 2e-4) {
  const seen = new Map<string, number>();
  for (let v = 0; v < count(m); v++) { const k = [0, 1, 2].map((c) => Math.round(m.p[v * 3 + c] / eps)).join(); if (!seen.has(k)) seen.set(k, m.src[v]); m.src[v] = seen.get(k)!; }
}
function append(a: Mesh, b: Mesh) {
  const o = count(a), s = Math.max(0, ...a.src) + 1;
  a.p.push(...b.p); a.uv.push(...b.uv); a.j.push(...b.j); a.w.push(...b.w); b.src.forEach((v) => a.src.push(v + s)); b.i.forEach((v) => a.i.push(v + o));
  if (a.c && b.c) a.c.push(...b.c);
}
const bvh = (m: Mesh) => { const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(Float32Array.from(m.p), 3)).setIndex([...m.i]); const b = new MeshBVH(g); return { b, g }; };
/** Distance signée d'un point à une surface (négative à l'intérieur). */
function signed(s: ReturnType<typeof bvh>, p: THREE.Vector3) {
  const h = s.b.closestPointToPoint(p, { point: V(), distance: 0, faceIndex: 0 })!, ix = s.g.index!, ps = s.g.attributes.position as THREE.BufferAttribute;
  const [a, b, c] = [0, 1, 2].map((k) => V().fromBufferAttribute(ps, ix.getX(h.faceIndex * 3 + k))), n = b.sub(a).cross(c.sub(a)).normalize();
  const d = p.clone().sub(h.point);
  return { d: d.dot(n) < 0 ? -h.distance : h.distance, side: Math.abs(d.dot(n)) / Math.max(1e-6, h.distance), point: h.point };
}
/** Arêtes de bord (cols, ourlets, manches). */
function border(m: Mesh) {
  const e = new Map<string, [number, number]>();
  for (let t = 0; t < m.i.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = m.i[t + k], b = m.i[t + ((k + 1) % 3)], f = `${m.src[a]},${m.src[b]}`, r = `${m.src[b]},${m.src[a]}`;
    if (e.has(r)) e.delete(r); else e.set(f, [a, b]);
  }
  return [...e.values()];
}

/** Raccourcit un pantalon : coupe nette perpendiculaire à la cuisse, ourlet replié, jambe un peu évasée. */
function cut(m: Mesh, H: THREE.Vector3[], t: number, flare: number) {
  const legs = ['l', 'r'].map((s) => { const a = H[bone(`thigh_${s}`)], b = H[bone(`calf_${s}`)], d = b.clone().sub(a), len = d.length(); d.normalize(); return { a, d, len, at: a.clone().addScaledVector(d, len * t) }; });
  const leg = (p: THREE.Vector3) => legs[p.x > 0 ? 0 : 1];
  const depth = (p: THREE.Vector3) => { const l = leg(p); return p.clone().sub(l.at).dot(l.d); }; // > 0 : sous la coupe
  const out: Mesh = { p: [], uv: [], j: [], w: [], src: [], i: [] }, map = new Map<string, number>();
  let next = Math.max(...m.src) + 1;
  const keep = (v: number) => { const k = `${v}`; if (!map.has(k)) { map.set(k, count(out)); out.p.push(...m.p.slice(v * 3, v * 3 + 3)); out.uv.push(...m.uv.slice(v * 2, v * 2 + 2)); out.j.push(...m.j.slice(v * 4, v * 4 + 4)); out.w.push(...m.w.slice(v * 4, v * 4 + 4)); out.src.push(m.src[v]); } return map.get(k)!; };
  const srcOf = new Map<string, number>(), hem = new Set<number>();
  const mid = (a: number, b: number) => {
    const [lo, hi] = a < b ? [a, b] : [b, a], k = `${lo}|${hi}`;
    if (!map.has(k)) {
      const pa = at(m, lo), pb = at(m, hi), da = depth(pa), db = depth(pb), u = da / (da - db), best = u < 0.5 ? lo : hi;
      map.set(k, count(out)); hem.add(count(out));
      out.p.push(...pa.lerp(pb, u).toArray()); out.uv.push(...[0, 1].map((c) => m.uv[lo * 2 + c] * (1 - u) + m.uv[hi * 2 + c] * u));
      out.j.push(...m.j.slice(best * 4, best * 4 + 4)); out.w.push(...m.w.slice(best * 4, best * 4 + 4));
      const s = [m.src[lo], m.src[hi]].sort((x, y) => x - y).join(); if (!srcOf.has(s)) srcOf.set(s, next++); out.src.push(srcOf.get(s)!);
    }
    return map.get(k)!;
  };
  for (let i = 0; i < m.i.length; i += 3) {
    const v = [m.i[i], m.i[i + 1], m.i[i + 2]], up = v.map((x) => depth(at(m, x)) <= 0), poly: number[] = [];
    for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3]; if (up[k]) poly.push(keep(a)); if (up[k] !== up[(k + 1) % 3]) poly.push(mid(a, b)); }
    for (let k = 2; k < poly.length; k++) out.i.push(poly[0], poly[k - 1], poly[k]);
  }
  const n = normals(out);
  for (let v = 0; v < count(out); v++) { const p = at(out, v), k = THREE.MathUtils.smoothstep(depth(p), -0.16, 0); put(out, v, p.addScaledVector(V(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]), flare * k)); }
  // ourlet : le bord se replie vers l'intérieur, le tissu a donc une épaisseur
  const inner = new Map<number, number>();
  const fold = (v: number, inward: number, up: number) => { const l = leg(at(out, v)), p = at(out, v), ax = l.a.clone().addScaledVector(l.d, p.clone().sub(l.a).dot(l.d)), o = count(out); out.p.push(...p.add(ax.sub(p).setLength(inward)).addScaledVector(l.d, -up).toArray()); out.uv.push(...out.uv.slice(v * 2, v * 2 + 2)); out.j.push(...out.j.slice(v * 4, v * 4 + 4)); out.w.push(...out.w.slice(v * 4, v * 4 + 4)); out.src.push(next + out.src[v]); return o; };
  const edges = border(out).filter(([a, b]) => hem.has(a) && hem.has(b));
  for (const [a, b] of edges) { for (const v of [a, b]) if (!inner.has(v)) inner.set(v, fold(v, 0.005, 0.012)); out.i.push(b, a, inner.get(a)!, b, inner.get(a)!, inner.get(b)!); }
  return { m: out, below: (p: THREE.Vector3) => depth(p) > -0.028 };
}

/* --------------------------------------------------------------- textures */
type Img = { d: Buffer; w: number; h: number };
const read = async (file: string, size?: number): Promise<Img> => { let s = sharp(`${MH}textures/${file}`).ensureAlpha(); if (size) s = s.resize(size, size, { fit: 'fill' }); const { data, info } = await s.raw().toBuffer({ resolveWithObject: true }); return { d: data, w: info.width, h: info.height }; };
async function ktx(name: string, im: Img, kind: 'color' | 'normal' = 'color') {
  if (GEO && !(process.env.TEX ?? '').split(',').includes(name)) return;
  const log = console.log; console.log = () => {};
  const out = await encodeToKTX2(new Uint8Array(4), { isUASTC: false, generateMipmap: true, qualityLevel: kind === 'color' ? 200 : 220, compressionLevel: 2, isNormalMap: kind === 'normal', isPerceptual: kind === 'color', isSetKTX2SRGBTransferFunc: kind === 'color', imageDecoder: async () => ({ data: new Uint8Array(im.d), width: im.w, height: im.h }) } as never);
  console.log = log;
  writeFileSync(`${OUT}${name}.ktx2`, out);
  console.log(`  ${name}.ktx2 ${im.w}x${im.h} ${(out.length / 1024).toFixed(0)} Ko`);
}
/** Teinte un tissu en gardant ses plis : la luminosité relative module la nouvelle couleur. */
function tint(im: Img, hex: string, keep = 0, contrast = 1) {
  const c = new THREE.Color(hex).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace), t = [c.r * 255, c.g * 255, c.b * 255];
  let sum = 0, n = 0;
  const L = (i: number) => im.d[i] * 0.3 + im.d[i + 1] * 0.59 + im.d[i + 2] * 0.11;
  for (let i = 0; i < im.d.length; i += 16) if (im.d[i + 3] > 128 && L(i) > 12 && L(i) < 246) { sum += L(i); n++; }
  const mean = sum / Math.max(1, n);
  for (let i = 0; i < im.d.length; i += 4) { const k = Math.max(0.15, 1 + (L(i) / mean - 1) * contrast); for (let q = 0; q < 3; q++) im.d[i + q] = Math.max(0, Math.min(255, t[q] * k * (1 - keep) + im.d[i + q] * keep)); }
  return im;
}
/** Rogne la texture à la zone utilisée par le maillage et recale ses coordonnées. */
async function crop(m: Mesh, im: Img, size: number): Promise<Img> {
  let [x0, y0, x1, y1] = [1, 1, 0, 0];
  for (let v = 0; v < count(m); v++) { const x = m.uv[v * 2], y = 1 - m.uv[v * 2 + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const e = 6 / im.w;
  x0 = Math.max(0, x0 - e); y0 = Math.max(0, y0 - e); x1 = Math.min(1, x1 + e); y1 = Math.min(1, y1 + e);
  const l = Math.floor(x0 * im.w), t = Math.floor(y0 * im.h), w = Math.min(im.w - l, Math.ceil((x1 - x0) * im.w)), h = Math.min(im.h - t, Math.ceil((y1 - y0) * im.h));
  for (let v = 0; v < count(m); v++) { m.uv[v * 2] = (m.uv[v * 2] * im.w - l) / w; m.uv[v * 2 + 1] = 1 - ((1 - m.uv[v * 2 + 1]) * im.h - t) / h; }
  const near = (n: number) => { let p = 128; while (p < n * 0.8 && p < size) p *= 2; return Math.min(p, size); };
  const W = near(w), H = near(h);
  return { d: await sharp(im.d, { raw: { width: im.w, height: im.h, channels: 4 } }).extract({ left: l, top: t, width: w, height: h }).resize(W, H, { fit: 'fill' }).raw().toBuffer(), w: W, h: H };
}
/** Étire les bords des pièces de tissu sur le fond uni, pour les coutures qui débordent. */
function spread(im: Img, steps = 40) {
  const { d, w, h } = im, bg = [d[4 * (w * 40 + 40)], d[4 * (w * 40 + 40) + 1], d[4 * (w * 40 + 40) + 2]], n = w * h;
  const free = new Uint8Array(n);
  for (let i = 0; i < n; i++) free[i] = Math.abs(d[i * 4] - bg[0]) + Math.abs(d[i * 4 + 1] - bg[1]) + Math.abs(d[i * 4 + 2] - bg[2]) < 30 ? 1 : 0;
  // les rayures sombres ne sont pas du fond : seules comptent les grandes zones vides
  const solid = (i: number) => { const x = i % w, y = (i / w) | 0; for (let q = -6; q <= 6; q += 3) for (let r = -6; r <= 6; r += 3) { const X = x + q, Y = y + r; if (X >= 0 && Y >= 0 && X < w && Y < h && !free[Y * w + X]) return true; } return false; };
  const hole = new Uint8Array(n); for (let i = 0; i < n; i++) hole[i] = free[i] && !solid(i) ? 1 : 0;
  // liseré de fondu : lui aussi remplacé
  for (let q = 0; q < 9; q++) { const c = hole.slice(); for (let i = w; i < n - w; i++) if (!c[i] && (c[i - 1] || c[i + 1] || c[i - w] || c[i + w])) hole[i] = 1; }
  for (let q = 0; q < steps; q++) { const c = hole.slice(); for (let i = w; i < n - w; i++) if (c[i]) for (const o of [i - 1, i + 1, i - w, i + w]) if (!c[o]) { d.copyWithin(i * 4, o * 4, o * 4 + 4); hole[i] = 0; break; } }
  return im;
}
/** Efface une pince sombre au bord d'une pièce : le tissu voisin y est recopié en miroir. */
function mirror(im: Img, x: number, y0: number, y1: number, width: number) {
  const k = im.w / 2048;
  for (let y = Math.round(y0 * k); y < Math.min(im.h, y1 * k); y++) for (let q = 1; q < Math.abs(width) * k; q++) { const X = Math.round(x * k), t = Math.sign(width) * q, o = (y * im.w + X - t) * 4; im.d.copyWithin((y * im.w + X + t) * 4, o, o + 4); }
}
/** Cheveux : la couleur déborde sous les zones transparentes, sinon un liseré clair apparaît. */
function bleed(im: Img) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < im.d.length; i += 4) if (im.d[i + 3] > 200) { r += im.d[i]; g += im.d[i + 1]; b += im.d[i + 2]; n++; }
  for (let i = 0; i < im.d.length; i += 4) { const a = im.d[i + 3] / 255, k = Math.min(1, a * 1.6); [r, g, b].forEach((s, q) => { im.d[i + q] = im.d[i + q] * k + (s / n) * (1 - k); }); }
  return im;
}
/** Peint une texture d'après la position 3D de chaque pixel. */
function paint(m: Mesh, size: number, f: (p: THREE.Vector3, n: THREE.Vector3, w: Map<number, number>) => { c: number[]; h: number }) {
  const col = Buffer.alloc(size * size * 4), hgt = new Float32Array(size * size), on = new Uint8Array(size * size), n = normals(m);
  for (let t = 0; t < m.i.length; t += 3) {
    const v = [m.i[t], m.i[t + 1], m.i[t + 2]], u = v.map((x) => [m.uv[x * 2] * size, (1 - m.uv[x * 2 + 1]) * size]);
    const A = (u[1][0] - u[0][0]) * (u[2][1] - u[0][1]) - (u[2][0] - u[0][0]) * (u[1][1] - u[0][1]);
    if (Math.abs(A) < 1e-6) continue;
    const xs = u.map((q) => q[0]), ys = u.map((q) => q[1]);
    for (let y = Math.max(0, Math.floor(Math.min(...ys)) - 1); y <= Math.min(size - 1, Math.ceil(Math.max(...ys)) + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(...xs)) - 1); x <= Math.min(size - 1, Math.ceil(Math.max(...xs)) + 1); x++) {
      const px = x + 0.5, py = y + 0.5, b1 = ((px - u[0][0]) * (u[2][1] - u[0][1]) - (u[2][0] - u[0][0]) * (py - u[0][1])) / A, b2 = ((u[1][0] - u[0][0]) * (py - u[0][1]) - (px - u[0][0]) * (u[1][1] - u[0][1])) / A, b0 = 1 - b1 - b2;
      const inside = b0 >= 0 && b1 >= 0 && b2 >= 0;
      if (Math.min(b0, b1, b2) * Math.sqrt(Math.abs(A)) < -2.5 || (!inside && on[y * size + x])) continue;
      const w = new Map<number, number>(), P = V(), Q = V();
      [b0, b1, b2].forEach((b, k) => { P.addScaledVector(at(m, v[k]), b); Q.addScaledVector(V(n[v[k] * 3], n[v[k] * 3 + 1], n[v[k] * 3 + 2]), b); for (let q = 0; q < 4; q++) w.set(m.j[v[k] * 4 + q], (w.get(m.j[v[k] * 4 + q]) ?? 0) + m.w[v[k] * 4 + q] * b); });
      const r = f(P, Q.normalize(), w), o = y * size + x;
      col.set([...r.c.map((c) => Math.max(0, Math.min(255, c))), 255], o * 4); hgt[o] = r.h; if (inside) on[o] = 1; else on[o] = Math.max(on[o], 0);
    }
  }
  const nor = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const g = (a: number, b: number) => hgt[Math.min(size - 1, Math.max(0, b)) * size + Math.min(size - 1, Math.max(0, a))];
    const q = V(-(g(x + 1, y) - g(x - 1, y)), g(x, y + 1) - g(x, y - 1), 1).normalize();
    nor.set([q.x * 127 + 128, q.y * 127 + 128, q.z * 127 + 128, 255], (y * size + x) * 4);
  }
  return { col: { d: col, w: size, h: size }, nor: { d: nor, w: size, h: size } };
}

/* ------------------------------------------------- squelette et animations */
const rest = await io.read(`${CLIPS}variations/base.glb`);
const restJoints = rest.getRoot().listSkins()[0].listJoints();
const names = restJoints.map((j) => j.getName());
const world = (() => {
  const q = new Map<string, THREE.Quaternion>(), p = new Map<string, THREE.Vector3>(), local = new Map<string, THREE.Quaternion>();
  const walk = (n: GNode, m: THREE.Matrix4) => {
    const l = new THREE.Matrix4().compose(V().fromArray(n.getTranslation()), new THREE.Quaternion().fromArray(n.getRotation()), V().fromArray(n.getScale())), w = m.clone().multiply(l), Q = new THREE.Quaternion(), P = V();
    w.decompose(P, Q, V()); q.set(n.getName(), Q); p.set(n.getName(), P); local.set(n.getName(), new THREE.Quaternion().fromArray(n.getRotation()));
    n.listChildren().forEach((k) => walk(k, w));
  };
  const top = restJoints.find((j) => j.getName() === 'root')!, up = top.getParentNode();
  walk(top, up ? new THREE.Matrix4().fromArray(up.getWorldMatrix()) : new THREE.Matrix4());
  return { q, p, local, base: up ? new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().fromArray(up.getWorldMatrix())) : new THREE.Quaternion() };
})();
/** Os suivant, qui donne la direction de chaque segment. */
const NEXT: Record<string, string> = { thigh: 'calf', calf: 'foot', upperarm: 'lowerarm', lowerarm: 'hand', index_01: 'index_02', index_02: 'index_03', middle_01: 'middle_02', middle_02: 'middle_03', ring_01: 'ring_02', ring_02: 'ring_03', pinky_01: 'pinky_02', pinky_02: 'pinky_03', thumb_01: 'thumb_02', thumb_02: 'thumb_03' };
/** Rotation qui amène chaque os de la pose de MakeHuman (bras baissés) à celle des animations (bras en croix). */
function swings(H: THREE.Vector3[]) {
  const S = new Map<string, THREE.Quaternion>(), h = (n: string) => H[bone(n)], w = (n: string) => world.p.get(n)!;
  const frame = (x: THREE.Vector3, hint: THREE.Vector3) => { const a = x.clone().normalize(), c = a.clone().cross(hint).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, c.clone().cross(a), c)); };
  for (const b of BONES) {
    const m = /^(.*)_([lr])$/.exec(b), base = m?.[1] ?? b, s = m?.[2];
    let q = new THREE.Quaternion();
    if (base === 'hand') q = frame(w(`middle_01_${s}`).clone().sub(w(b)), w(`index_01_${s}`).clone().sub(w(`pinky_01_${s}`))).multiply(frame(h(`middle_01_${s}`).clone().sub(h(b)), h(`index_01_${s}`).clone().sub(h(`pinky_01_${s}`))).invert());
    else if (base === 'foot') { const f = (d: THREE.Vector3) => d.setY(0).normalize(); q.setFromUnitVectors(f(h(`ball_${s}`).clone().sub(h(b))), f(w(`ball_${s}`).clone().sub(w(b)))); }
    else if (NEXT[base]) q.setFromUnitVectors(h(`${NEXT[base]}_${s}`).clone().sub(h(b)).normalize(), w(`${NEXT[base]}_${s}`).clone().sub(w(b)).normalize());
    S.set(b, q);
  }
  for (const s of ['l', 'r']) { S.set(`ball_${s}`, S.get(`foot_${s}`)!.clone()); for (const f of ['index', 'middle', 'ring', 'pinky', 'thumb']) S.set(`${f}_03_${s}`, S.get(`${f}_02_${s}`)!.clone()); }
  return S;
}

/* --------------------------------------------------------- construction */
const SHAPE: Record<Gender, BodyShape> = {
  femme: { gender: 0, age: 0.5, muscle: 0.55, weight: 0.47, race: { african: 0.5, asian: 0.15, caucasian: 0.35 } },
  homme: { gender: 1, age: 0.5, muscle: 0.56, weight: 0.48, race: { african: 0.5, asian: 0.15, caucasian: 0.35 } },
};
type Garment = { m: Mesh; hides: Set<number> };
type Recipe = { from: string; part?: 'haut' | 'bas'; cut?: [number, number]; tint?: string; keep?: number; contrast?: number; size?: number; bleed?: boolean };
const RECIPES: Record<Gender, Record<string, Recipe>> = {
  femme: {
    pull: { from: 'toigo_fisherman_sweater' }, chemise: { from: 'female_elegantsuit01', part: 'haut', bleed: true }, tee: { from: 'joepal_crude_t-shirt_female', tint: '#cbbd9f', size: 512 },
    jean: { from: 'female_casualsuit02', part: 'bas', size: 1024 }, marine: { from: 'cortu_jeans_shorts', size: 512 }, bermuda: { from: 'toigo_wool_pants', cut: [0.62, 0.012], tint: '#7a6248', contrast: 1.2, size: 512 },
    baskets: { from: 'shoes05', size: 1024 }, bottines: { from: 'toigo_ankle_boots_female', tint: '#2a1a12', keep: 0.05, size: 512 }, babies: { from: 'toigo_mj_cloth_shoes', tint: '#6b1722', size: 512 },
    carre: { from: 'toigo_curled_under_bob', tint: '#3a2217', contrast: 0.75 }, afro: { from: 'afro01', tint: '#1b1310', contrast: 0.6 }, queue: { from: 'ponytail01', tint: '#2a1a13', contrast: 0.8 },
  },
  homme: {
    pull: { from: 'toigo_fisherman_sweater', tint: '#2f5140' }, chemise: { from: 'male_casualsuit03', part: 'haut', bleed: true }, polo: { from: 'namuhekam_male_polo_shirt', tint: '#c08a3a' },
    jean: { from: 'male_casualsuit04', part: 'bas', cut: [0.86, 0.01] }, chino: { from: 'toigo_wool_pants', cut: [0.8, 0.014], tint: '#a98f68', contrast: 1.2, size: 512 }, cargo: { from: 'cortu_cargo_pants', cut: [0.92, 0.008], tint: '#4b5238', keep: 0.25, size: 1024 },
    baskets: { from: 'shoes06', size: 1024 }, cuir: { from: 'shoes01', size: 1024 }, bottines: { from: 'toigo_ankle_boots_male', tint: '#3b2a22', keep: 0.2, size: 512 },
    court: { from: 'short02', tint: '#201611', contrast: 0.8 }, afro: { from: 'afro01', tint: '#17110e', contrast: 0.6 }, meches: { from: 'short04', tint: '#2b1c14', contrast: 0.8 },
  },
};
const lum = async (f: string) => read(f);

/** Un tissu ne moule pas la poitrine : la forme qui porte les vêtements est lissée à cet endroit. */
function drape(cur: Float32Array, H: THREE.Vector3[]) {
  const b = bodyPiece(cur), y = H[bone('neck_01')].y, links = new Map<number, Set<number>>();
  for (let i = 0; i < b.index.length; i += 3) for (let k = 0; k < 3; k++) { const p = b.source[b.index[i + k]], q = b.source[b.index[i + ((k + 1) % 3)]]; for (const [m, n] of [[p, q], [q, p]]) { if (!links.has(m)) links.set(m, new Set()); links.get(m)!.add(n); } }
  const at = (v: number) => V(cur[v * 3], cur[v * 3 + 1], cur[v * 3 + 2]).divideScalar(10);
  const zone = [...links.keys()].map((v) => { const p = at(v); return [v, THREE.MathUtils.smoothstep(p.z, 0.05, 0.085) * THREE.MathUtils.smoothstep(p.y, y - 0.3, y - 0.24) * (1 - THREE.MathUtils.smoothstep(p.y, y - 0.12, y - 0.08)) * (Math.abs(p.x) < 0.15 ? 1 : 0)] as const; }).filter(([, k]) => k > 0);
  for (let q = 0; q < 160; q++) for (const [v, k] of zone) { const c = V(), l = links.get(v)!; l.forEach((o) => c.add(at(o))); at(v).lerp(c.divideScalar(l.size), 0.5 * k).multiplyScalar(10).toArray(cur, v * 3); }
}
async function build(g: Gender) {
  console.log(`== ${g}`);
  const cur = morph(SHAPE[g]), H = heads(cur);
  if (g === 'femme') drape(cur, H.head);
  const body = bodyPiece(cur), R = RECIPES[g];
  const ids = { hair: HAIRS[g].map((o) => o.id), top: TOPS[g].map((o) => o.id), shorts: SHORTS[g].map((o) => o.id), shoes: SHOES[g].map((o) => o.id) };
  // « dehors » se mesure sur la peau : les revers d'un ourlet ont, eux, des normales retournées
  const bodyMesh = mesh(body), bodyN = normals(bodyMesh), bodyTree = bvh(bodyMesh);
  const outward = (p: THREE.Vector3) => {
    const f = bodyTree.b.closestPointToPoint(p, { point: V(), distance: 0, faceIndex: 0 })!, o = V();
    for (let k = 0; k < 3; k++) { const v = bodyTree.g.index!.getX(f.faceIndex * 3 + k); o.addScaledVector(V(bodyN[v * 3], bodyN[v * 3 + 1], bodyN[v * 3 + 2]), 1 / (0.002 + at(bodyMesh, v).distanceTo(f.point))); }
    return o.normalize();
  };
  const NEAR = 0.012;
  /** Garde chaque vêtement au moins `gap` au-dessus de la peau. */
  const lift = (m: Mesh, gap: number) => {
    for (let v = 0; v < count(m); v++) {
      const p = at(m, v), f = bodyTree.b.closestPointToPoint(p, { point: V(), distance: 0, faceIndex: 0 })!, o = outward(p), d = p.clone().sub(f.point).dot(o);
      if (d < gap && f.distance < 0.03) put(m, v, p.addScaledVector(o, gap - d));
    }
  };
  /** Peau réellement couverte : un tissu passe devant (ou juste derrière), loin de tout ourlet. */
  const covered = (m: Mesh, margin: number) => {
    const tree = bvh(m), edge = border(m).map(([a]) => at(m, a)), out = new Set<number>(), done = new Set<number>();
    for (let v = 0; v < count(bodyMesh); v++) {
      const s = bodyMesh.src[v]; if (done.has(s)) continue; done.add(s);
      const p = at(bodyMesh, v), n = V(bodyN[v * 3], bodyN[v * 3 + 1], bodyN[v * 3 + 2]);
      const front = tree.b.raycastFirst(new THREE.Ray(p.clone().addScaledVector(n, -0.006), n), THREE.DoubleSide);
      if (front && front.distance < 0.06 && !edge.some((e) => e.distanceTo(p) < margin)) out.add(s);
    }
    return out;
  };
  /** Le tissu suit exactement la peau la plus proche : rien ne se croise quand la hanche ou le genou plie. */
  const follow = (m: Mesh, blend: (p: THREE.Vector3) => number) => {
    for (let v = 0; v < count(m); v++) {
      const p = at(m, v), k = blend(p); if (k <= 0) continue;
      const f = bodyTree.b.closestPointToPoint(p, { point: V(), distance: 0, faceIndex: 0 })!, t = [0, 1, 2].map((q) => bodyTree.g.index!.getX(f.faceIndex * 3 + q));
      const bc = THREE.Triangle.getBarycoord(f.point, at(bodyMesh, t[0]), at(bodyMesh, t[1]), at(bodyMesh, t[2]), V()) ?? V(1, 0, 0), sum = new Map<number, number>();
      for (let q = 0; q < 4; q++) { sum.set(m.j[v * 4 + q], (sum.get(m.j[v * 4 + q]) ?? 0) + m.w[v * 4 + q] * (1 - k)); t.forEach((b, c) => sum.set(bodyMesh.j[b * 4 + q], (sum.get(bodyMesh.j[b * 4 + q]) ?? 0) + bodyMesh.w[b * 4 + q] * bc.getComponent(c) * k)); }
      const best = [...sum].filter(([, x]) => x > 0.002).sort((a, b) => b[1] - a[1]).slice(0, 4), total = best.reduce((x, [, y]) => x + y, 0);
      for (let q = 0; q < 4; q++) { m.j[v * 4 + q] = best[q]?.[0] ?? 0; m.w[v * 4 + q] = (best[q]?.[1] ?? 0) / total; }
    }
  };
  const garments = new Map<string, Garment>();
  const textured: [string, Recipe, Mesh][] = [];
  for (const id of [...ids.hair, ...ids.top, ...ids.shorts, ...ids.shoes]) {
    const r = R[id], it = item(r.from, cur);
    let index: ArrayLike<number> = it.index;
    if (r.part) index = islands(it).filter((l) => { let y = 0; for (const v of l) y += it.pos[it.source[v] * 3 + 1]; return (y / l.length > H.head[bone('pelvis')].y + 0.12) === (r.part === 'haut'); }).flat();
    if (ids.top.includes(id as never) || ids.shorts.includes(id as never)) { const ok = new Set(islands(it).filter((l) => l.length > (r.part === 'bas' ? 1500 : 120)).flat()); index = Array.from(index).filter((_, i, l) => ok.has(l[i])); }
    let m = mesh(it, index);
    weld(m);
    let hides = new Set(it.hides);
    if (r.part) { const mid = H.head[bone('pelvis')].y + 0.09; hides = new Set([...hides].filter((v) => (body.pos[v * 3 + 1] > mid) === (r.part === 'haut'))); }
    if (r.cut) { const c = cut(m, H.head, ...r.cut); m = c.m; hides = new Set([...hides].filter((v) => { const p = V().fromArray(body.pos, v * 3); return !(p.y < H.head[bone('pelvis')].y + 0.05 && c.below(p)); })); }
    garments.set(id, { m, hides });
    textured.push([id, r, m]);
  }
  // ensemble grand froid
  const suit = snowsuit(cur, H.head, body);
  garments.set('froid', { m: suit.m, hides: new Set(Array.from({ length: N }, (_, v) => v).filter((v) => suit.covers(v))) });

  // le haut passe toujours par-dessus le short : on l'écarte partout où il serait trop près
  const bottoms = ids.shorts.map((s) => bvh(garments.get(s)!.m));
  for (const t of ids.top) {
    const m = garments.get(t)!.m, limit = H.head[bone('pelvis')].y + 0.19;
    const links = new Map<number, Set<number>>(), first = new Map<number, number>();
    for (let i = 0; i < m.i.length; i += 3) for (let k = 0; k < 3; k++) { const a = m.src[m.i[i + k]], b = m.src[m.i[i + ((k + 1) % 3)]]; for (const [x, y] of [[a, b], [b, a]]) { if (!links.has(x)) links.set(x, new Set()); links.get(x)!.add(y); } }
    for (let v = 0; v < count(m); v++) if (!first.has(m.src[v])) first.set(m.src[v], v);
    for (let pass = 0; pass < 3; pass++) {
      const need = new Map<number, number>(), out = new Map<number, THREE.Vector3>(), dir = (v: number) => out.get(m.src[v])!;
      for (const [s, v] of first) out.set(s, outward(at(m, v)));
      for (const [s, v] of first) {
        const p = at(m, v), d = dir(v); if (p.y > limit || Math.abs(p.x) > 0.27) continue;
        let k = 0;
        for (const b of bottoms) {
          // le tissu le plus à l'extérieur que l'on rencontre en sortant, ou celui qui affleure dessous
          for (const h of b.b.raycast(new THREE.Ray(p, d), THREE.DoubleSide)) if (h.distance < 0.03) k = Math.max(k, h.distance + 0.009);
          const under = b.b.raycastFirst(new THREE.Ray(p, d.clone().negate()), THREE.DoubleSide);
          if (under && under.distance < 0.009) k = Math.max(k, 0.009 - under.distance);
        }
        if (k) need.set(s, k);
      }
      if (!need.size) break;
      // un revers et son endroit bougent ensemble
      { const list = [...need].map(([s, k]) => [at(m, first.get(s)!), k] as const); for (const [s, v] of first) { const p = at(m, v); if (p.y < limit) for (const [q, k] of list) if (k > (need.get(s) ?? 0) && q.distanceTo(p) < NEAR) need.set(s, k); } }
      // déplacement étalé puis lissé : le tissu garde un tombé régulier
      const move = new Map([...first.keys()].map((s) => [s, need.get(s) ?? 0]));
      for (let q = 0; q < 5; q++) for (const [s, v] of [...move]) { const l = [...(links.get(s) ?? [])], avg = l.reduce((x, o) => x + move.get(o)!, 0) / Math.max(1, l.length); move.set(s, Math.max(need.get(s) ?? 0, v * 0.3 + avg * 0.7)); }
      for (let v = 0; v < count(m); v++) { const d = move.get(m.src[v])!; if (d > 1e-5) put(m, v, at(m, v).addScaledVector(dir(v), d)); }
      console.log(`  ${t} : ${need.size} points écartés, au plus ${(Math.max(...need.values()) * 1000).toFixed(0)} mm`);
    }
  }
  // et le short disparaît là où le haut le recouvre largement
  for (const s of ids.shorts) {
    const m = garments.get(s)!.m;
    m.hide = new Array(count(m)).fill(0);
    ids.top.forEach((t) => {
      const top = garments.get(t)!.m, cover = bvh(top), low = border(top).map(([a]) => at(top, a)).filter((p) => p.y < H.head[bone('pelvis')].y + 0.2 && Math.abs(p.x) < 0.27);
      for (let v = 0; v < count(m); v++) {
        const p = at(m, v), hit = cover.b.raycastFirst(new THREE.Ray(p, outward(p)), THREE.DoubleSide);
        if (hit && hit.distance < 0.08 && Math.min(...low.map((q) => q.distanceTo(p))) > 0.045 && p.y > Math.min(...low.map((q) => q.y))) m.hide![v] |= 1 << HIDE_ORDER.indexOf(`top:${TOPS[g].findIndex((o) => o.id === t)}` as never);
      }
    });
  }

  for (const id of [...ids.top, ...ids.shorts, ...ids.shoes]) {
    const o = garments.get(id)!;
    lift(o.m, ids.shoes.includes(id) ? 0.0035 : ids.top.includes(id as never) ? 0.005 : 0.007);
    if (ids.shorts.includes(id as never)) follow(o.m, () => 1);
    if (ids.top.includes(id as never)) follow(o.m, (p) => Math.abs(p.x) > 0.25 ? 0 : 1 - THREE.MathUtils.smoothstep(p.y, H.head[bone('pelvis')].y + 0.12, H.head[bone('pelvis')].y + 0.22));
    const c = covered(o.m, ids.shoes.includes(id) ? 0.012 : 0.034);
    o.hides = ids.shoes.includes(id) ? new Set([...c, ...o.hides]) : c;
  }

  // corps : un masque de bits dit quels vêtements cachent chaque sommet
  const bits = new Array(N).fill(0);
  const mark = (slot: string, list: string[]) => list.forEach((id, k) => { for (const v of garments.get(id)!.hides) bits[v] |= 1 << HIDE_ORDER.indexOf(`${slot}:${k}` as never); });
  mark('top', ids.top); mark('shorts', ids.shorts); mark('shoes', ids.shoes); mark('suit', ['froid']);
  const combos: number[] = [1 << HIDE_ORDER.indexOf('suit:0' as never)];
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 3; c++) combos.push([`top:${a}`, `shorts:${b}`, `shoes:${c}`].reduce((x, k) => x | (1 << HIDE_ORDER.indexOf(k as never)), 0));
  const seen: number[] = [];
  for (let i = 0; i < body.index.length; i += 3) { const v = [0, 1, 2].map((k) => body.source[body.index[i + k]]); if (combos.some((c) => !v.some((x) => bits[x] & c))) seen.push(body.index[i], body.index[i + 1], body.index[i + 2]); }
  let skin = mesh(body, seen);
  skin.hide = skin.src.map((s) => bits[s]);
  skin = simplify(skin, g === 'femme' ? 12500 : 12500);

  const face = await faceMesh(g, cur);
  // semelles : hauteur à ajouter pour que chaque chaussure repose au sol
  const ground = Math.min(...[...body.source].map((s) => body.pos[s * 3 + 1])), soles = [...ids.shoes, 'froid'].map((id) => { const m = garments.get(id)!.m; let y = 9; for (let v = 0; v < count(m); v++) y = Math.min(y, m.p[v * 3 + 1]); return +(ground - y).toFixed(4); });

  // textures
  for (const [id, r, m] of textured) {
    let im = await lum(item(r.from, cur).texture);
    if (HAIRS[g].some((h) => h.id === id)) { if (r.tint) tint(im, r.tint, r.keep, r.contrast); bleed(im); im = { d: await sharp(im.d, { raw: { width: im.w, height: im.h, channels: 4 } }).resize(512, 512).raw().toBuffer(), w: 512, h: 512 }; } else { if (r.bleed) spread(im); if (r.from === 'female_elegantsuit01') { mirror(im, 545, 1600, 2010, 66); mirror(im, 1692, 715, 1122, -66); } if (r.tint) tint(im, r.tint, r.keep, r.contrast); for (let i = 3; i < im.d.length; i += 4) im.d[i] = 255; im = await crop(m, im, r.size ?? 1024); }
    await ktx(`${g}-${id}`, im);
  }
  for (const s of SKINS) await ktx(`${g}-peau-${s.id}`, await skinTexture(g, s.source));
  await ktx(`${g}-visage`, face.im);
  if (g === 'femme') await ktx('bottes-froid', await read('rehmanpolanski_viking_boots.jpg', 512));
  await ktx(`${g}-froid`, suit.col); await ktx(`${g}-froid-nor`, suit.nor, 'normal');

  /* document */
  const doc = new Document(), buf = doc.createBuffer();
  const acc = (a: Float32Array | Uint8Array | Uint16Array | Uint32Array, t: 'VEC2' | 'VEC3' | 'VEC4' | 'SCALAR' | 'MAT4') => doc.createAccessor().setArray(a as never).setType(t).setBuffer(buf);
  const S = swings(H.head), O = new Map<string, THREE.Quaternion>(), nodes = new Map<string, GNode>();
  const root = doc.createNode('root'); nodes.set('Root', root); O.set('Root', new THREE.Quaternion());
  const origin = V(0, ground, 0), used = BONES.filter((b) => b !== 'Root');
  for (const b of used) {
    const eye = b.startsWith('eye'), parent = eye ? 'head' : BONES[PARENT[bone(b)]];
    O.set(b, eye ? O.get('head')!.clone() : S.get(b)!.clone().invert().multiply(world.q.get(b)!));
    const inv = O.get(parent)!.clone().invert(), hp = parent === 'Root' ? origin : H.head[bone(parent)];
    const n = doc.createNode(b).setTranslation(H.head[bone(b)].clone().sub(hp).applyQuaternion(inv).toArray()).setRotation(inv.clone().multiply(O.get(b)!).toArray() as never);
    nodes.set(b, n); nodes.get(parent)!.addChild(n);
  }
  const ibm = new Float32Array(used.length * 16);
  used.forEach((b, k) => new THREE.Matrix4().compose(H.head[bone(b)].clone().sub(origin), O.get(b)!, V(1, 1, 1)).invert().toArray(ibm, k * 16));
  const sk = doc.createSkin('avatar').setSkeleton(root).setInverseBindMatrices(acc(ibm, 'MAT4'));
  used.forEach((b) => sk.addJoint(nodes.get(b)!));
  const slot = BONES.map((b) => Math.max(0, used.indexOf(b)));
  const holder = doc.createNode(g); holder.addChild(root);
  const add = (name: string, m: Mesh) => {
    const n = m.n ?? normals(m), p = Float32Array.from(m.p); for (let v = 1; v < p.length; v += 3) p[v] -= ground;
    const w = new Uint8Array(m.w.length); // poids sur 8 bits, somme exacte
    for (let v = 0; v < count(m); v++) { const q = m.w.slice(v * 4, v * 4 + 4).map((x) => Math.round(x * 255)); q[0] += 255 - q.reduce((a, b) => a + b, 0); w.set(q, v * 4); }
    const pr = doc.createPrimitive().setIndices(acc(count(m) > 65535 ? Uint32Array.from(m.i) : Uint16Array.from(m.i), 'SCALAR')).setAttribute('POSITION', acc(p, 'VEC3')).setAttribute('NORMAL', acc(n, 'VEC3'))
      .setAttribute('JOINTS_0', acc(Uint8Array.from(m.j.map((j, k) => (m.w[k] ? slot[j] : 0))), 'VEC4')).setAttribute('WEIGHTS_0', acc(w, 'VEC4').setNormalized(true)).setMaterial(doc.createMaterial(name));
    if (m.c) pr.setAttribute('COLOR_0', acc(Float32Array.from(m.c), 'VEC3')); else pr.setAttribute('TEXCOORD_0', acc(Float32Array.from(m.uv.map((u, k) => (k % 2 ? 1 - u : u))), 'VEC2'));
    if (m.hide) pr.setAttribute('_HIDE', acc(Uint16Array.from(m.hide), 'SCALAR'));
    holder.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(pr)).setSkin(sk));
    console.log(`  ${name.padEnd(16)} ${String(m.i.length / 3).padStart(6)} triangles`);
  };
  add('corps', skin); add('visage', face.m);
  for (const [k, list] of Object.entries(ids)) list.forEach((id) => add(`${k}:${id}`, garments.get(id)!.m));
  add('suit:froid', suit.m); add('suit-boots:froid', suit.boots); add('suit-extra:froid', suit.extra);
  doc.createScene(g).addChild(holder);
  holder.setExtras({ soles });

  // animations
  const ratio = (H.head[bone('pelvis')].y - ground) / world.p.get('pelvis')!.y;
  const FILES: Record<string, [string, boolean?]> = { idle: ['idle-subtle'], walk: ['walk-relaxed'], run: ['run-female'], sit: ['sitting-idle'], sitdown: ['sitting-enter'], carry: ['walk-carry'], pick: ['pickup-table'], put: ['pickup-table', true], drink: ['consume'], stroke: ['fixing-kneeling'], ...(process.env.LAB ? Object.fromEntries(process.env.LAB.split(',').map((f) => [f, [f] as [string]])) : {}) };
  for (const [name, [file, back]] of Object.entries(FILES)) {
    const a = (await io.read(`${CLIPS}animations/${file}.glb`)).getRoot().listAnimations()[0], tr = new Map<string, { t: Float32Array; v: number[][] }>();
    let end = 0;
    for (const ch of a.listChannels()) { const s = ch.getSampler()!, t = Float32Array.from(s.getInput()!.getArray()!), o = s.getOutput()!; end = Math.max(end, t[t.length - 1]); tr.set(`${ch.getTargetNode()?.getName()}.${ch.getTargetPath()}`, { t, v: Array.from({ length: o.getCount() }, (_, i) => o.getElement(i, [])) }); }
    const quat = (b: string, t: number) => { const k = tr.get(`${b}.rotation`); if (!k) return world.local.get(b)!.clone(); let i = 0; while (i < k.t.length - 2 && k.t[i + 1] <= t) i++; const j = Math.min(i + 1, k.t.length - 1), u = j === i ? 0 : THREE.MathUtils.clamp((t - k.t[i]) / (k.t[j] - k.t[i]), 0, 1); return new THREE.Quaternion().fromArray(k.v[i]).slerp(new THREE.Quaternion().fromArray(k.v[j]), u); };
    const pos = (t: number) => { const k = tr.get('pelvis.translation'); if (!k) return null; let i = 0; while (i < k.t.length - 2 && k.t[i + 1] <= t) i++; const j = Math.min(i + 1, k.t.length - 1), u = j === i ? 0 : THREE.MathUtils.clamp((t - k.t[i]) / (k.t[j] - k.t[i]), 0, 1); return V().fromArray(k.v[i]).lerp(V().fromArray(k.v[j]), u); };
    const nF = Math.max(2, Math.round(end * 30) + 1), times = Float32Array.from({ length: nF }, (_, i) => (i / (nF - 1)) * end), out = doc.createAnimation(name), input = acc(times, 'SCALAR');
    const chan = (b: string, path: 'rotation' | 'translation', data: Float32Array) => { const s = doc.createAnimationSampler().setInput(input).setOutput(acc(data, path === 'rotation' ? 'VEC4' : 'VEC3')).setInterpolation('LINEAR'); out.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(nodes.get(b)!).setTargetPath(path).setSampler(s)); };
    const rootQ = (t: number) => world.base.clone().multiply(quat('root', t));
    for (const b of used) {
      if (b.startsWith('eye') || !names.includes(b)) continue;
      const d = new Float32Array(nF * 4); let last: THREE.Quaternion | null = null;
      for (let i = 0; i < nF; i++) { const t = back ? end - times[i] : times[i]; const q = b === 'pelvis' ? rootQ(t).multiply(quat(b, t)) : quat(b, t); if (last && last.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); last = q; q.toArray(d, i * 4); }
      chan(b, 'rotation', d);
    }
    const d = new Float32Array(nF * 3), rp = world.p.get('pelvis')!, hp = H.head[bone('pelvis')].clone().sub(origin);
    for (let i = 0; i < nF; i++) { const p = pos(back ? end - times[i] : times[i]); (p ? p.applyQuaternion(rootQ(0)).sub(rp).multiplyScalar(ratio).add(hp) : hp).toArray(d, i * 3); }
    chan('pelvis', 'translation', d);
  }
  await doc.transform(resample(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const glb = await io.writeBinary(doc);
  writeFileSync(`${OUT}${g}.glb`, glb);
  console.log(`  ${g}.glb ${(glb.length / 1024).toFixed(0)} Ko ; taille ${(Math.max(...[...body.source].map((s) => body.pos[s * 3 + 1])) - ground).toFixed(2)} m ; jambes x${ratio.toFixed(3)} ; semelles ${soles}`);
}

/** Allège la peau sans toucher aux frontières des vêtements. */
function simplify(m: Mesh, target: number): Mesh {
  const lock = new Uint8Array(count(m));
  for (let i = 0; i < m.i.length; i += 3) { const v = [m.i[i], m.i[i + 1], m.i[i + 2]]; if (new Set(v.map((x) => m.hide![x])).size > 1) v.forEach((x) => { lock[x] = 1; }); }
  const n = normals(m), at4 = new Float32Array(count(m) * 5);
  for (let v = 0; v < count(m); v++) at4.set([n[v * 3], n[v * 3 + 1], n[v * 3 + 2], m.uv[v * 2], m.uv[v * 2 + 1]], v * 5);
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(m.i), Float32Array.from(m.p), 3, at4, 5, [0.35, 0.35, 0.35, 0.6, 0.6], lock, target * 3, 0.02);
  const map = new Map<number, number>(), o: Mesh = { p: [], uv: [], j: [], w: [], src: [], i: [], hide: [] }, nn: number[] = [];
  for (const v of idx) { if (!map.has(v)) { map.set(v, count(o)); o.p.push(...m.p.slice(v * 3, v * 3 + 3)); o.uv.push(...m.uv.slice(v * 2, v * 2 + 2)); o.j.push(...m.j.slice(v * 4, v * 4 + 4)); o.w.push(...m.w.slice(v * 4, v * 4 + 4)); o.src.push(m.src[v]); o.hide!.push(m.hide![v]); nn.push(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]); } o.i.push(map.get(v)!); }
  o.n = Float32Array.from(nn);
  return o;
}
async function skinTexture(g: Gender, source: string): Promise<Img> { return read(`skin_young_${source}_${g === 'femme' ? 'female' : 'male'}.jpg`, 1024); }

/** Yeux, sourcils et cils réunis dans un seul maillage et une seule image. */
async function faceMesh(g: Gender, cur: Float32Array) {
  const im: Img = { d: Buffer.alloc(1024 * 1024 * 4), w: 1024, h: 1024 }, out: Mesh = { p: [], uv: [], j: [], w: [], src: [], i: [] };
  const parts: [string, number, number][] = [['low-poly', 0, 0], ['eyebrow001', 512, 0], ['eyelashes01', 0, 512]];
  if (g === 'homme') parts[1][0] = 'eyebrow008';
  for (const [id, x, y] of parts) {
    const it = item(id, cur), t = await read(it.texture, 512), m = mesh(it), eye = id === 'low-poly';
    if (eye) for (let v = 0; v < count(m); v++) { m.j.splice(v * 4, 4, bone(m.p[v * 3] > 0 ? 'eye_l' : 'eye_r'), 0, 0, 0); m.w.splice(v * 4, 4, 1, 0, 0, 0); }
    else for (let i = 0; i < t.d.length; i += 4) { t.d[i] = 24; t.d[i + 1] = 16; t.d[i + 2] = 12; }
    if (eye) for (let i = 0; i < t.d.length; i += 4) { t.d[i] = t.d[i] * 0.62; t.d[i + 1] = t.d[i + 1] * 0.6; t.d[i + 2] = t.d[i + 2] * 0.6; }
    for (let r = 0; r < 512; r++) t.d.copy(im.d, ((y + r) * 1024 + x) * 4, r * 512 * 4, (r + 1) * 512 * 4);
    for (let v = 0; v < count(m); v++) { m.uv[v * 2] = (x + m.uv[v * 2] * 512) / 1024; m.uv[v * 2 + 1] = 1 - (y + (1 - m.uv[v * 2 + 1]) * 512) / 1024; }
    append(out, m);
  }
  return { m: out, im };
}

/** Combinaison matelassée, bottes fourrées, gants, col et capuche doublés de fourrure. */
function snowsuit(cur: Float32Array, H: THREE.Vector3[], body: Piece) {
  const base = item('matcreator_mc-skinsuit_2022', cur), m = mesh(base);
  weld(m);
  const knee = H[bone('calf_l')].y, ankle = H[bone('foot_l')].y, bootTop = ankle + (knee - ankle) * 0.62, pelvis = H[bone('pelvis')].y, neck = H[bone('neck_01')].y;
  const boots0 = item('rehmanpolanski_viking_boots', cur), boots = mesh(boots0);
  weld(boots);
  const n = normals(m), side = (p: THREE.Vector3) => (p.x > 0 ? 'l' : 'r');
  // coordonnée le long du membre : sert au gonflant et au matelassage
  const along = (p: THREE.Vector3, w: Map<number, number>) => {
    let arm = 0; for (const [b, k] of w) if (/upperarm|lowerarm|hand/.test(BONES[b])) arm += k;
    const s = side(p), sh = H[bone(`upperarm_${s}`)], el = H[bone(`lowerarm_${s}`)], ha = H[bone(`hand_${s}`)], up = el.clone().sub(sh), lo = ha.clone().sub(el), L = up.length();
    const t = p.clone().sub(sh).dot(up.clone().normalize());
    return arm > 0.5 ? { arm, d: t < L ? t : L + p.clone().sub(el).dot(lo.clone().normalize()), len: L + lo.length() } : { arm, d: p.y, len: 0 };
  };
  const wOf = (v: number) => { const w = new Map<number, number>(); for (let q = 0; q < 4; q++) w.set(m.j[v * 4 + q], (w.get(m.j[v * 4 + q]) ?? 0) + m.w[v * 4 + q]); return w; };
  const cuff = new Map<number, number>();
  for (let v = 0; v < count(m); v++) {
    const p = at(m, v), a = along(p, wOf(v));
    let k = 0.017;
    if (a.len) k *= THREE.MathUtils.smoothstep(a.len - a.d, -0.005, 0.05) * 0.8 + 0.25; else { k *= THREE.MathUtils.smoothstep(p.y, bootTop - 0.05, bootTop + 0.06); k *= 1 - 0.75 * THREE.MathUtils.smoothstep(p.y, neck - 0.06, neck); }
    // moins d'épaisseur entre les cuisses et sous les bras
    if (!a.len && p.y < pelvis && Math.sign(n[v * 3]) !== Math.sign(p.x) && Math.abs(p.x) < 0.09) k *= 0.45;
    cuff.set(v, k);
  }
  for (let v = 0; v < count(m); v++) put(m, v, at(m, v).addScaledVector(V(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]), cuff.get(v)!));
  // enlève ce que les bottes cachent
  m.i = m.i.filter((_, i, l) => { const t = i - (i % 3); return Math.max(...[0, 1, 2].map((k) => at(m, l[t + k]).y)) > bootTop - 0.05; });
  const NAVY = [38, 58, 82], RUST = [150, 58, 40], SEAM = 0.62, BAND = [214, 206, 188];
  const waist = pelvis + 0.115;
  const tex = paint(m, 1024, (p, nn, w) => {
    const a = along(p, w), step = a.len ? 0.062 : 0.068, u = (a.d / step + 100) % 1, puff = Math.sqrt(Math.max(0, Math.sin(u * Math.PI)));
    const yoke = !a.len ? p.y > neck - 0.17 : a.d < 0.07, zip = !a.len && nn.z > 0 && Math.abs(p.x) < 0.008 && p.y > pelvis - 0.02, belt = !a.len && Math.abs(p.y - waist) < 0.014, stripe = a.len > 0 && Math.abs(a.d - 0.17) < 0.011;
    // léger froissé du tissu
    const wr = Math.sin(p.x * 150 + Math.sin(p.y * 90) * 2) * Math.sin(p.y * 130 + p.z * 110) * 0.05 + Math.sin(p.x * 61 + p.y * 47 + p.z * 73) * 0.04;
    const c = belt ? [28, 26, 28] : zip ? [190, 160, 96] : stripe ? BAND : yoke ? RUST : NAVY, k = belt || zip || stripe ? 1 : SEAM + (1 - SEAM) * puff + wr;
    return { c: c.map((x) => x * k), h: (belt ? 1.6 : zip ? 2.2 : puff * 2.6 + wr * 3) };
  });
  // gants : la peau des mains, légèrement gonflée
  const hand = /hand|index|middle|ring|pinky|thumb/, extra: Mesh = { p: [], uv: [], j: [], w: [], src: [], i: [], c: [] };
  const wrist = (v: number) => { const p = V().fromArray(body.pos, v * 3), s = side(p), el = H[bone(`lowerarm_${s}`)], ha = H[bone(`hand_${s}`)], d = ha.clone().sub(el), L = d.length(); return Math.abs(p.x) > 0.25 ? p.sub(el).dot(d.normalize()) - L : -9; };
  const isHand = (v: number) => { for (let q = 0; q < 4; q++) if (body.weights[v * 4 + q] > 0.3 && hand.test(BONES[body.joints[v * 4 + q]])) return true; return wrist(v) > -0.035; };
  const idx: number[] = [];
  for (let i = 0; i < body.index.length; i += 3) if ([0, 1, 2].every((k) => isHand(body.source[body.index[i + k]]))) idx.push(body.index[i], body.index[i + 1], body.index[i + 2]);
  const gl = mesh(body, idx), gn = normals(gl), thin = new THREE.Color(0x2a211d);
  for (let v = 0; v < count(gl); v++) { const back = THREE.MathUtils.clamp((-wrist(gl.src[v]) + 0.02) / 0.05, 0, 1); put(gl, v, at(gl, v).addScaledVector(V(gn[v * 3], gn[v * 3 + 1], gn[v * 3 + 2]), 0.0045 + 0.016 * back)); }
  { const [s] = MeshoptSimplifier.simplify(Uint32Array.from(gl.i), Float32Array.from(gl.p), 3, 3600 * 3 / 2, 0.02); gl.i = [...s]; }
  gl.c = gl.src.flatMap(() => thin.toArray());
  append(extra, gl);
  // col et capuche rabattue : bourrelets doublés de fourrure
  const FUR = new THREE.Color(0xd9c7a5), RUSTC = new THREE.Color(0x7a2415);
  const solid = (geo: THREE.BufferGeometry, c: THREE.Color, js: [string, number][], shade: (p: THREE.Vector3) => number = () => 1) => {
    const ps = geo.attributes.position, o: Mesh = { p: [], uv: [], j: [], w: [], src: [], i: [...geo.index!.array], c: [] };
    for (let v = 0; v < ps.count; v++) { const p = V().fromBufferAttribute(ps, v), k = shade(p); o.p.push(p.x, p.y, p.z); o.uv.push(0, 0); o.src.push(v); for (let q = 0; q < 4; q++) { o.j.push(js[q] ? bone(js[q][0]) : 0); o.w.push(js[q]?.[1] ?? 0); } o.c!.push(c.r * k, c.g * k, c.b * k); }
    weld(o); append(extra, o);
  };
  const nc = H[bone('neck_01')].clone(), r = H[bone('upperarm_l')].x * 0.47;
  const rnd = (v: number) => { const x = Math.sin(v * 127.1) * 43758.5453; return x - Math.floor(x); };
  const ring = new THREE.TorusGeometry(r, 0.03, 12, 60).rotateX(Math.PI / 2), rp = ring.attributes.position, seed = (p: THREE.Vector3) => rnd(Math.round(p.x * 5000) + Math.round(p.y * 5000) * 3.1 + Math.round(p.z * 5000) * 7.7);
  const tone = new Map<number, number>();
  for (let v = 0; v < rp.count; v++) { const p = V().fromBufferAttribute(rp, v), a = Math.atan2(p.z, p.x), k = seed(p), f = 0.86 + 0.3 * k, cx = Math.cos(a) * r, cz = Math.sin(a) * r, t = V(cx + (p.x - cx) * f, p.y * f, cz + (p.z - cz) * f); tone.set(v, 0.68 + 0.32 * k); rp.setXYZ(v, t.x * 1.02, t.y - t.z * 0.42, t.z * 1.1); }
  ring.translate(0, nc.y + 0.022, nc.z + 0.012);
  let nth = 0;
  solid(ring, FUR, [['spine_03', 0.75], ['neck_01', 0.25]], () => tone.get(nth++)!);
  const hood = new THREE.SphereGeometry(1, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.62), hp = hood.attributes.position;
  for (let v = 0; v < hp.count; v++) { const p = V().fromBufferAttribute(hp, v); hp.setXYZ(v, p.x * r * 1.22, -p.y * 0.115 + 0.03 - Math.max(0, p.z) * 0.02, p.z * 0.062 - 0.01); }
  hood.index!.array.reverse?.();
  hood.rotateX(0.25).translate(0, nc.y - 0.0, nc.z - r * 1.02);
  solid(hood, RUSTC, [['spine_03', 1]]);
  normals(extra); normals(boots);
  const covers = (v: number) => { const p = V().fromArray(body.pos, v * 3); return isHand(v) || (p.y < neck + 0.02 && !(p.z > 0.2 && false)); };
  return { m, boots, extra, col: tex.col, nor: tex.nor, covers };
}

for (const g of ['femme', 'homme'] as const) if (!process.env.ONLY || process.env.ONLY === g) await build(g);
