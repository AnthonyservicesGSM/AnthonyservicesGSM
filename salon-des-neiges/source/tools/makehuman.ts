/**
 * Lecture des corps, vêtements et cheveux CC0 de MakeHuman, au format compact
 * de vrm-avatar-maker (code MIT, © 2026 Flemming Funch, dont ce fichier reprend
 * les règles d'ajustement des vêtements au corps).
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';

export const MH = `${process.env.SALON_SOURCES ?? '/tmp/salon-sources'}/vrm-avatar-maker/web/assets/`;
type Layout = Record<string, [number, number, 'f' | 'I' | 'h' | 'H', string?]>;
const TYPED = { f: Float32Array, I: Uint32Array, h: Int16Array, H: Uint16Array };
const json = (f: string) => JSON.parse(readFileSync(MH + f, 'utf8'));

/** Déplie un fichier .bin.gz : les valeurs 16 bits y sont rangées par plans d'octets. */
function bin(file: string, layout: Layout) {
  const raw = gunzipSync(readFileSync(MH + file)), buf = new ArrayBuffer(raw.length);
  new Uint8Array(buf).set(raw);
  for (const [offset, count, , flag] of Object.values(layout)) {
    if (flag !== 'planes' && flag !== 'xyz') continue;
    const u8 = new Uint8Array(buf, offset, count * 2), copy = u8.slice(), n = count / 3;
    for (let i = 0; i < count; i++) {
      const from = flag === 'planes' ? i : (i % 3) * n + Math.floor(i / 3);
      u8[i * 2] = copy[from]; u8[i * 2 + 1] = copy[count + from];
    }
  }
  return (k: string) => { const [o, c, t] = layout[k]; return new TYPED[t](buf, o, c); };
}

const baseInfo = json('base.json'), base = bin('base.bin.gz', baseInfo.layout);
const macroInfo = json('macros.json'), macro = bin('macros.bin.gz', macroInfo.layout);
const rig = json('rig.json') as { bones: { name: string; parent: number; head: End; tail: End }[]; cubes: Record<string, number[]>; layout: Layout };
type End = { cube?: string; mean?: number[] };
const skinBin = bin('skin.bin.gz', rig.layout);
const joints = skinBin('joints'), weights = skinBin('weights');
export const BONES = rig.bones.map((b) => b.name);
export const PARENT = rig.bones.map((b) => b.parent);
export const N = baseInfo.vertexCount as number;

export type BodyShape = { gender: number; age: number; muscle: number; weight: number; race: Record<string, number> };
/** Un morceau de maillage : positions en mètres, sommets de rendu reliés à des sommets d'origine. */
export type Piece = { pos: Float32Array; source: Uint32Array; uv: Float32Array; index: Uint32Array; joints: Uint16Array; weights: Float32Array };

type Part = { lowest: number; highest: number; low: string; high: string };
/** Forme du corps selon les curseurs de MakeHuman, en décimètres. */
export function morph(shape: BodyShape) {
  const comp = (name: string, v: number) => {
    const out: [string, number][] = [];
    for (const p of macroInfo.macro.macrotargets[name].parts as Part[]) if (v > p.lowest && v < p.highest) {
      const k = (v - p.lowest) / (p.highest - p.lowest);
      if (p.low) out.push([p.low, 1 - k]);
      if (p.high) out.push([p.high, k]);
    }
    return out;
  };
  const g = comp('gender', shape.gender), a = comp('age', shape.age), m = comp('muscle', shape.muscle), w = comp('weight', shape.weight);
  const stack: [string, number][] = [];
  const sum = Object.values(shape.race).reduce((x, y) => x + y, 0);
  for (const [r, rw] of Object.entries(shape.race)) for (const [an, aw] of a) for (const [gn, gw] of g) stack.push([`${r}-${gn}-${an}`, (rw / sum) * aw * gw]);
  for (const [gn, gw] of g) for (const [an, aw] of a) for (const [mn, mw] of m) for (const [wn, ww] of w) stack.push([`universal-${gn}-${an}-${mn}-${wn}`, gw * aw * mw * ww]);
  const out = Float32Array.from(base('positions'));
  for (const [name, k] of stack) {
    if (k < 0.01 || !macroInfo.layout[`${name}:g`]) continue;
    const gaps = macro(`${name}:g`), d = macro(`${name}:d`), s = k * macroInfo.quant;
    for (let i = 0, v = -1; i < gaps.length; i++) { v += gaps[i]; for (let c = 0; c < 3; c++) out[v * 3 + c] += d[i * 3 + c] * s; }
  }
  return out;
}
export function heads(cur: Float32Array) {
  const at = (e: End) => {
    const list = e.cube ? rig.cubes[e.cube] : e.mean!, p = new THREE.Vector3();
    for (const i of list) p.add(new THREE.Vector3(cur[i * 3], cur[i * 3 + 1], cur[i * 3 + 2]));
    return p.divideScalar(list.length * 10);
  };
  return { head: rig.bones.map((b) => at(b.head)), tail: rig.bones.map((b) => at(b.tail)) };
}
export const bodyPiece = (cur: Float32Array): Piece => ({
  pos: cur.map((v) => v / 10), source: Uint32Array.from(base('source')), uv: Float32Array.from(base('uv')), index: Uint32Array.from(base('indices')),
  joints: Uint16Array.from(joints), weights: Float32Array.from(weights),
});
export type Item = Piece & { id: string; texture: string; cutout: boolean; hides: Uint32Array };
/** Ajuste un vêtement ou une coiffure au corps, avec ses poids d'os. */
export function item(id: string, cur: Float32Array): Item {
  const info = json(`items/${id}.json`), b = bin(`items/${id}.bin.gz`, info.layout);
  const refs = b('refs'), w = b('weights'), off = b('offsets'), n = info.vertexCount as number;
  const scale = [0, 1, 2].map((k) => { const s = info.scale['xyz'[k]]; return s ? Math.abs(cur[s[0] * 3 + k] - cur[s[1] * 3 + k]) / s[2] : 1; });
  const pos = new Float32Array(n * 3), J = new Uint16Array(n * 4), W = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const acc = new Map<number, number>();
    for (let r = 0; r < 3; r++) {
      const v = refs[i * 3 + r], k = w[i * 3 + r];
      for (let c = 0; c < 3; c++) pos[i * 3 + c] += k * cur[v * 3 + c] / 10;
      for (let q = 0; q < 4; q++) if (k && weights[v * 4 + q]) acc.set(joints[v * 4 + q], (acc.get(joints[v * 4 + q]) ?? 0) + weights[v * 4 + q] * k);
    }
    for (let c = 0; c < 3; c++) pos[i * 3 + c] += off[i * 3 + c] * scale[c] / 10;
    const top = [...acc].filter(([, x]) => x > 0.001).sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((s, [, x]) => s + x, 0) || 1;
    top.forEach(([j, x], q) => { J[i * 4 + q] = j; W[i * 4 + q] = x / sum; });
    if (!top.length) W[i * 4] = 1;
  }
  return { id, texture: info.texture, cutout: info.cutout, hides: Uint32Array.from(b('delete')), pos, source: Uint32Array.from(b('source')), uv: Float32Array.from(b('uv')), index: Uint32Array.from(b('indices')), joints: J, weights: W };
}
/** Morceaux non reliés entre eux (un ensemble haut + bas se sépare ainsi). */
export function islands(p: Piece) {
  const root = Int32Array.from({ length: p.pos.length / 3 }, (_, i) => i);
  const find = (i: number): number => { while (root[i] !== i) { root[i] = root[root[i]]; i = root[i]; } return i; };
  // sommets confondus : même endroit, même pièce
  const seen = new Map<string, number>();
  for (let i = 0; i < root.length; i++) { const k = [0, 1, 2].map((c) => Math.round(p.pos[i * 3 + c] * 20000)).join(); const o = seen.get(k); if (o === undefined) seen.set(k, i); else root[find(i)] = find(o); }
  for (let i = 0; i < p.index.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => find(p.source[p.index[i + k]])); root[b] = a; root[find(c)] = a; }
  const out = new Map<number, number[]>();
  for (let i = 0; i < p.index.length; i += 3) { const r = find(p.source[p.index[i]]); if (!out.has(r)) out.set(r, []); out.get(r)!.push(p.index[i], p.index[i + 1], p.index[i + 2]); }
  return [...out.values()].sort((a, b) => b.length - a.length);
}
export const box = (p: Piece, index: ArrayLike<number> = p.index) => {
  const b = new THREE.Box3(), v = new THREE.Vector3();
  for (let i = 0; i < index.length; i++) b.expandByPoint(v.fromArray(p.pos, p.source[index[i]] * 3));
  return b;
};
