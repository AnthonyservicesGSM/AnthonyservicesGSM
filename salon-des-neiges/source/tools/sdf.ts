/** Formes par distance signée : volumes fondus, coupes nettes, maillage, couleurs aux bords francs. */
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';

export type P3 = readonly [number, number, number];
export type F = (x: number, y: number, z: number) => number;
/** a, b : bornes ; renvoie 0 à 1 en douceur */
export const smooth = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const ell = (c: P3, r: P3): F => (x, y, z) => {
  const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k = Math.hypot(a, b, d), q = Math.hypot(a / r[0], b / r[1], d / r[2]);
  return q < 1e-6 ? -Math.min(...r) : (k * (k - 1)) / q;
};
/** capsule de a (rayon ra) à b (rayon rb) */
export const cap = (a: P3, b: P3, ra: number, rb = ra): F => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / l)); return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t); };
};
/** suite de capsules le long de points */
export const chain = (p: P3[], r: number[]): F => { const s = p.slice(1).map((q, i) => cap(p[i], q, r[i], r[i + 1])); return (x, y, z) => { let d = 1e3; for (const f of s) d = Math.min(d, f(x, y, z)); return d; }; };
/** anneau elliptique, incliné vers l'avant */
export const ring = (c: P3, rx: number, rz: number, r: number, tilt = 0): F => (x, y, z) => { const px = x - c[0], pz = z - c[2], a = Math.atan2(pz / rz, px / rx), ex = Math.cos(a) * rx, ez = Math.sin(a) * rz; return Math.hypot(px - ex, y - c[1] - ez * tilt, pz - ez) - r; };
/** boîte arrondie */
export const box = (c: P3, h: P3, r: number): F => (x, y, z) => { const a = Math.abs(x - c[0]) - h[0] + r, b = Math.abs(y - c[1]) - h[1] + r, d = Math.abs(z - c[2]) - h[2] + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r; };
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const join = (k: number, ...f: F[]): F => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d; };
export const both = (k: number, a: F, b: F): F => (x, y, z) => -smin(-a(x, y, z), -b(x, y, z), k);
export const minus = (k: number, a: F, b: F): F => (x, y, z) => -smin(-a(x, y, z), b(x, y, z), k);
export const grow = (f: F, e: number): F => (x, y, z) => f(x, y, z) - e;
/** garde ce qui est avant le point c dans la direction d */
export const before = (c: P3, d: P3): F => { const l = Math.hypot(...d); return (x, y, z) => ((x - c[0]) * d[0] + (y - c[1]) * d[1] + (z - c[2]) * d[2]) / l; };
export type Level = readonly [y: number, rx: number, rz: number, cz: number];
export const levelAt = (l: Level[], y: number) => { let i = 0; while (i < l.length - 2 && y > l[i + 1][0]) i++; const a = l[i], b = l[i + 1], t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0]))), p = l[Math.max(0, i - 1)], n = l[Math.min(l.length - 1, i + 2)];
  // Catmull-Rom : pas de cassure d'un niveau à l'autre
  return [1, 2, 3].map((k) => { const h = b[0] - a[0], ma = i ? ((b[k] - p[k]) / (b[0] - p[0])) * h : b[k] - a[k], mb = i < l.length - 2 ? ((n[k] - a[k]) / (n[0] - a[0])) * h : b[k] - a[k], t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * ma + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * mb; }); };
/** tronc : une ellipse par hauteur */
export const loft = (l: Level[], round = 0.02): F => { const y0 = l[0][0], y1 = l[l.length - 1][0]; return (x, y, z) => { const [rx, rz, cz] = levelAt(l, y), a = x / rx, b = (z - cz) / rz, k = Math.hypot(a, b), q = Math.hypot(a / rx, b / rz), d = q < 1e-6 ? -Math.min(rx, rz) : (k * (k - 1)) / q; return -smin(-d, -Math.max(y0 - y, y - y1), round); }; };

/* ---------------------------------------------------------------- maillage */
export type Shape = { p: number[]; n: number[]; c: number[]; j: number[]; w: number[]; i: number[]; hide?: number[]; uv?: number[] };
export const count = (s: Shape) => s.p.length / 3;
/** Surface de f dans la boîte lo-hi. keep : triangles gardés, selon leur centre. */
export function net(f: F, lo: P3, hi: P3, c: number, keep?: (x: number, y: number, z: number) => boolean): Shape {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / c) + 1), at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const v = new Float32Array(n[0] * n[1] * n[2]).fill(1), B = 4, skip = c * B * 1.4;
  for (let k = 0; k < n[2]; k += B) for (let j = 0; j < n[1]; j += B) for (let i = 0; i < n[0]; i += B) {
    const m = f(lo[0] + (i + 1.5) * c, lo[1] + (j + 1.5) * c, lo[2] + (k + 1.5) * c), far = Math.abs(m) > skip;
    for (let z = k; z < Math.min(k + B, n[2]); z++) for (let y = j; y < Math.min(j + B, n[1]); y++) for (let x = i; x < Math.min(i + B, n[0]); x++) v[at(x, y, z)] = far ? m : f(lo[0] + x * c, lo[1] + y * c, lo[2] + z * c);
  }
  const id = new Int32Array(v.length).fill(-1), pos: number[] = [], tri: number[] = [];
  const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], g = new Float32Array(8);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let mask = 0;
    for (let q = 0; q < 8; q++) { g[q] = v[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (g[q] < 0) mask |= 1 << q; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, s = 0;
    for (const [a, b] of E) { if ((g[a] < 0) === (g[b] < 0)) continue; const t = g[a] / (g[a] - g[b]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; s++; }
    id[at(i, j, k)] = pos.length / 3;
    pos.push(lo[0] + (i + sx / s) * c, lo[1] + (j + sy / s) * c, lo[2] + (k + sz / s) * c);
  }
  const quad = (a: number, b: number, d: number, e: number, flip: boolean) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; if (keep && !keep((pos[a * 3] + pos[d * 3]) / 2, (pos[a * 3 + 1] + pos[d * 3 + 1]) / 2, (pos[a * 3 + 2] + pos[d * 3 + 2]) / 2)) return; if (flip) tri.push(a, d, b, a, e, d); else tri.push(a, b, d, a, d, e); };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const s = v[at(i, j, k)] < 0;
    if (s !== v[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== v[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== v[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  // chaque sommet est ramené sur la surface exacte
  const h = c * 0.3, nor: number[] = [], q = new THREE.Vector3(), nn = new THREE.Vector3();
  const grad = () => nn.set(f(q.x + h, q.y, q.z) - f(q.x - h, q.y, q.z), f(q.x, q.y + h, q.z) - f(q.x, q.y - h, q.z), f(q.x, q.y, q.z + h) - f(q.x, q.y, q.z - h)).normalize();
  for (let i = 0; i < pos.length; i += 3) { q.fromArray(pos, i); for (let t = 0; t < 2; t++) { const d = f(q.x, q.y, q.z); grad(); q.addScaledVector(nn, -Math.max(-c, Math.min(c, d)) * 0.8); } grad(); q.toArray(pos, i); nor.push(nn.x, nn.y, nn.z); }
  return { p: pos, n: nor, c: [], j: [], w: [], i: tri };
}
export function add(a: Shape, b: Shape) { const o = count(a); for (const k of ['p', 'n', 'c', 'j', 'w'] as const) for (const v of b[k]) a[k].push(v); if (a.hide && b.hide) for (const v of b.hide) a.hide.push(v); for (const v of b.i) a.i.push(v + o); return a; }

/** Colorie : chaque couche recolore l'intérieur de g (g < 0), et les triangles sont coupés le long du bord, qui reste net. */
export type Layer = [g: F, color: number];
export function paint(s: Shape, base: number, layers: Layer[]): Shape {
  let cur = s; const col = new THREE.Color(base);
  cur.c = Array.from({ length: count(s) * 3 }, (_, i) => col.toArray()[i % 3]);
  for (const [g, color] of layers) {
    const v = Array.from({ length: count(cur) }, (_, i) => { const d = g(cur.p[i * 3], cur.p[i * 3 + 1], cur.p[i * 3 + 2]); return Math.abs(d) < 2e-5 ? 2e-5 : d; });
    if (!v.some((d) => d < 0)) continue;
    const out: Shape = { p: [], n: [], c: [], j: [], w: [], i: [] }, map = new Map<string, number>(), ink = new THREE.Color(color).toArray();
    const vert = (a: number, inside: boolean) => { const k = `${a}${inside}`; let o = map.get(k); if (o === undefined) { o = count(out); map.set(k, o); out.p.push(...cur.p.slice(a * 3, a * 3 + 3)); out.n.push(...cur.n.slice(a * 3, a * 3 + 3)); out.c.push(...(inside ? ink : cur.c.slice(a * 3, a * 3 + 3))); } return o; };
    const edge = (a: number, b: number, inside: boolean) => {
      const [l, h] = a < b ? [a, b] : [b, a], k = `${l}|${h}${inside}`; let o = map.get(k);
      if (o === undefined) { o = count(out); map.set(k, o); const t = v[l] / (v[l] - v[h]), m = (q: number[]) => [0, 1, 2].map((e) => q[l * 3 + e] * (1 - t) + q[h * 3 + e] * t); out.p.push(...m(cur.p)); out.n.push(...new THREE.Vector3(...m(cur.n)).normalize().toArray()); out.c.push(...(inside ? ink : cur.c.slice(l * 3, l * 3 + 3))); }
      return o;
    };
    for (let i = 0; i < cur.i.length; i += 3) {
      const t = [cur.i[i], cur.i[i + 1], cur.i[i + 2]];
      for (const inside of [true, false]) {
        const poly: number[] = [];
        for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], A = v[a] < 0 === inside, B = v[b] < 0 === inside; if (A) poly.push(vert(a, inside)); if (A !== B) poly.push(edge(a, b, inside)); }
        for (let k = 2; k < poly.length; k++) out.i.push(poly[0], poly[k - 1], poly[k]);
      }
    }
    cur = out;
  }
  return cur;
}
/** Allège sans bouger les bords de couleur. */
export function light(s: Shape, target: number, error = 0.0012): Shape {
  const n = count(s), pos = Float32Array.from(s.p), [idx] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(s.i), pos, 3, Float32Array.from(s.n), 3, [0.25, 0.25, 0.25], null, target * 3, error / MeshoptSimplifier.getScale(pos, 3));
  const map = new Int32Array(n).fill(-1), out: Shape = { p: [], n: [], c: [], j: [], w: [], i: [] }, N: [('p' | 'n' | 'c' | 'j' | 'w'), number][] = [['p', 3], ['n', 3], ['c', 3], ['j', 4], ['w', 4]];
  for (const v of idx) { if (map[v] < 0) { map[v] = count(out); for (const [k, m] of N) if (s[k].length) out[k].push(...s[k].slice(v * m, v * m + m)); } out.i.push(map[v]); }
  return out;
}
