/** Calcul de l'éclairage indirect (deux rebonds) par lancer de rayons. */
import { parentPort, workerData } from 'node:worker_threads';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { BAY, SALON } from '../src/world/layout.ts';
import { LIGHTS } from '../src/world/lighting-data.ts';

const { sTri, sAlb, sPos, sNrm, sOut, cursor, count, nTexel, rays } = workerData;
const tri = new Float32Array(sTri), alb = new Float32Array(sAlb), pos = new Float32Array(sPos), nrm = new Float32Array(sNrm), out = new Float32Array(sOut);
const cur = new Int32Array(cursor);
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(tri, 3));
geo.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: tri.length / 3 }, (_, i) => i), 1));
const bvh = new MeshBVH(geo, { targetLeafSize: 6, indirect: true } as never);

const EPS = 0.004;
const ray = new THREE.Ray();
const tmp = new THREE.Vector3();
let seed = 1;
const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const L = LIGHTS.map((l) => {
  const p = new THREE.Vector3(...l.pos);
  const dir = l.spot ? new THREE.Vector3(...l.spot.target).sub(p).normalize() : null;
  return { ...l, p, dir, c0: l.spot ? Math.cos(l.spot.angle) : 0, c1: l.spot ? Math.cos(l.spot.angle * (1 - l.spot.penumbra)) : 0 };
});
const sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const blocked = (o: THREE.Vector3, d: THREE.Vector3, far: number) => {
  ray.origin.copy(o); ray.direction.copy(d);
  return bvh.raycastFirst(ray, THREE.DoubleSide, 0, far) !== null;
};
const toL = new THREE.Vector3();
/** apport d'une lumière au point p (origine déjà décalée) */
function lightAt(l: (typeof L)[number], p: THREE.Vector3, n: THREE.Vector3, shadow: boolean): number {
  toL.set(l.p.x + (rand() - 0.5) * 2 * l.radius, l.p.y + (rand() - 0.5) * 2 * l.radius, l.p.z + (rand() - 0.5) * 2 * l.radius).sub(p);
  const d = toL.length();
  toL.divideScalar(d);
  const c = toL.dot(n);
  if (c <= 0) return 0;
  let e = (l.power * c) / Math.max(0.12, d * d);
  if (l.dir) e *= sm(l.c0, l.c1, -toL.dot(l.dir));
  if (e < 1e-4) return 0;
  if (shadow && blocked(p, toL, d - 0.03)) return 0;
  return e;
}
const dirFrom = (n: THREE.Vector3, u1: number, u2: number, o: THREE.Vector3) => {
  const r = Math.sqrt(u1), a = 2 * Math.PI * u2;
  const [x, y, z] = [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u1)];
  const s = n.z >= 0 ? 1 : -1, k = -1 / (s + n.z), b = n.x * n.y * k;
  return o.set(x * (1 + s * n.x * n.x * k) + y * b + z * n.x, x * s * b + y * (s + n.y * n.y * k) + z * n.y, -x * s * n.x - y * n.y + z * n.z);
};
/** luminance du ciel si le rayon s'échappe par la baie */
const sky = (o: THREE.Vector3, d: THREE.Vector3) => {
  if (d.z >= 0) return 0;
  const t = (SALON.z0 - 0.1 - o.z) / d.z;
  const x = o.x + d.x * t, y = o.y + d.y * t;
  if (t < 0 || x < BAY.x0 || x > BAY.x1 || y < 0 || y > BAY.h) return 0;
  return d.y > 0 ? 0.75 + d.y * 0.5 : 0.8;
};
const q = new THREE.Vector3(), qn = new THREE.Vector3(), d1 = new THREE.Vector3(), d2 = new THREE.Vector3();
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
const acc = [0, 0, 0, 0];
/** suit un rayon ; w = atténuation par canal */
function trace(o: THREE.Vector3, d: THREE.Vector3, w: number[], depth: number) {
  ray.origin.copy(o); ray.direction.copy(d);
  const h = bvh.raycastFirst(ray, THREE.DoubleSide) as { point: THREE.Vector3; faceIndex: number } | null;
  if (!h) { acc[3] += sky(o, d) * ((w[0] + w[1] + w[2]) / 3); return; }
  const f = h.faceIndex;
  a.fromArray(tri, f * 9); b.fromArray(tri, f * 9 + 3); c.fromArray(tri, f * 9 + 6);
  qn.copy(b).sub(a).cross(tmp.copy(c).sub(a)).normalize();
  if (qn.dot(d) > 0) qn.negate();
  const at = q.copy(h.point).addScaledVector(qn, EPS).clone();
  const n = qn.clone();
  const w2 = [w[0] * alb[f * 3], w[1] * alb[f * 3 + 1], w[2] * alb[f * 3 + 2]];
  // deux lumières tirées au sort selon leur apport sans ombre
  let sum = 0;
  const e = L.map((l) => (sum += lightAt(l, at, n, false), sum));
  if (sum > 0) for (let k = 0; k < 2; k++) {
    const r = rand() * sum;
    const i = e.findIndex((v) => v >= r);
    const l = L[Math.max(0, i)];
    const p = (e[i] - (i ? e[i - 1] : 0)) / sum;
    if (p <= 0) continue;
    // plafonné : un échantillon isolé très fort laisserait un point brillant
    const v = Math.min(5, lightAt(l, at, n, true) / p / 2 / Math.PI);
    for (let j = 0; j < 3; j++) acc[j] += v * l.color[j] * w2[j];
  }
  if (depth < 2) trace(at, dirFrom(n, rand(), rand(), d2).clone(), w2, depth + 1);
}
const baked = L.filter((l) => !l.live);
const p = new THREE.Vector3(), n = new THREE.Vector3();
for (;;) {
  const start = Atomics.add(cur, 0, 512);
  if (start >= count) break;
  if (start % 51200 === 0) parentPort!.postMessage(`  ${((start / count) * 100).toFixed(0)} %`);
  for (let i = start; i < Math.min(count, start + 512); i++) {
    seed = i * 7919 + 17;
    const N = i < nTexel ? rays[0] : rays[1];
    n.fromArray(nrm, i * 3).normalize();
    p.fromArray(pos, i * 3).addScaledVector(n, EPS * 1.5);
    acc.fill(0);
    const sq = Math.ceil(Math.sqrt(N));
    const NN = sq * sq;
    for (let k = 0; k < NN; k++) trace(p, dirFrom(n, ((k % sq) + rand()) / sq, (Math.floor(k / sq) + rand()) / sq, d1).clone(), [Math.PI, Math.PI, Math.PI], 1);
    for (let j = 0; j < 4; j++) acc[j] /= NN;
    const S = i < nTexel ? 16 : 8;
    for (const l of baked) {
      let s = 0;
      for (let k = 0; k < S; k++) s += lightAt(l, p, n, true);
      s /= S;
      for (let j = 0; j < 3; j++) acc[j] += s * l.color[j];
    }
    out.set(acc, i * 4);
  }
}
