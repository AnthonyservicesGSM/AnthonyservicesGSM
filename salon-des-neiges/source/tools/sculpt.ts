/**
 * Modelage : des volumes arrondis, fondus les uns dans les autres, deviennent une
 * seule peau lisse attachée à un squelette. Sert au chat et aux personnages.
 */
import * as THREE from 'three';

type P3 = readonly [number, number, number];
export type Blob = {
  /** indice de l'os qui l'entraîne */
  bone: number;
  /** capsule de a (rayon ra) vers b (rayon rb) */
  a: P3; b?: P3; ra: number; rb?: number;
  /** étirement autour de a */
  scale?: P3;
  /** fondu avec le reste, en mètres */
  k?: number;
  color?: number;
  /** creuse au lieu d'ajouter */
  cut?: boolean;
};
export type SculptOptions = { cell: number; /** étendue du passage d'un os à l'autre */ bend?: number; paint?: (p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color) => void };

const roundCone = (x: number, y: number, z: number, b: Blob) => {
  const [ax, ay, az] = b.a;
  let px = x - ax, py = y - ay, pz = z - az, m = 1;
  if (b.scale) { px /= b.scale[0]; py /= b.scale[1]; pz /= b.scale[2]; m = Math.min(...b.scale); }
  if (!b.b) return (Math.hypot(px, py, pz) - b.ra) * m;
  const bx = b.b[0] - ax, by = b.b[1] - ay, bz = b.b[2] - az, l = bx * bx + by * by + bz * bz;
  const t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / l));
  return (Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (b.ra + ((b.rb ?? b.ra) - b.ra) * t)) * m;
};
/** distance signée à la forme entière */
export function field(blobs: Blob[]) {
  return (x: number, y: number, z: number) => {
    let d = 1e3;
    for (const b of blobs) {
      const e = roundCone(x, y, z, b), k = b.k ?? 0.02;
      if (b.cut) { const h = Math.max(k - Math.abs(d + e), 0) / k; d = Math.max(d, -e) + h * h * k * 0.25; continue; }
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    return d;
  };
}
/** Maillage par « surface nets » : un sommet par case traversée, puis recalé sur la surface. */
export function sculpt(blobs: Blob[], o: SculptOptions): THREE.BufferGeometry {
  const f = field(blobs), c = o.cell, lo = [1e3, 1e3, 1e3], hi = [-1e3, -1e3, -1e3];
  for (const b of blobs) if (!b.cut) for (const [p, r] of [[b.a, b.ra], [b.b ?? b.a, b.rb ?? b.ra]] as [P3, number][]) for (let i = 0; i < 3; i++) {
    const s = b.scale?.[i] ?? 1, q = b.a[i] + (p[i] - b.a[i]) * s, m = r * s + c * 3;
    lo[i] = Math.min(lo[i], q - m); hi[i] = Math.max(hi[i], q + m);
  }
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / c) + 1), at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const v = new Float32Array(n[0] * n[1] * n[2]).fill(1), B = 4, skip = c * B * 1.25;
  // les blocs loin de la surface ne sont pas calculés
  for (let k = 0; k < n[2]; k += B) for (let j = 0; j < n[1]; j += B) for (let i = 0; i < n[0]; i += B) {
    const m = f(lo[0] + (i + 1.5) * c, lo[1] + (j + 1.5) * c, lo[2] + (k + 1.5) * c), far = Math.abs(m) > skip;
    for (let z = k; z < Math.min(k + B, n[2]); z++) for (let y = j; y < Math.min(j + B, n[1]); y++) for (let x = i; x < Math.min(i + B, n[0]); x++)
      v[at(x, y, z)] = far ? m : f(lo[0] + x * c, lo[1] + y * c, lo[2] + z * c);
  }
  const id = new Int32Array(v.length).fill(-1), pos: number[] = [], index: number[] = [];
  const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], g = new Float32Array(8);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let mask = 0;
    for (let q = 0; q < 8; q++) { g[q] = v[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (g[q] < 0) mask |= 1 << q; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, s = 0;
    for (const [a, b] of E) {
      if ((g[a] < 0) === (g[b] < 0)) continue;
      const t = g[a] / (g[a] - g[b]);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; s++;
    }
    id[at(i, j, k)] = pos.length / 3;
    pos.push(lo[0] + (i + sx / s) * c, lo[1] + (j + sy / s) * c, lo[2] + (k + sz / s) * c);
  }
  const quad = (a: number, b: number, d: number, e: number, flip: boolean) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; if (flip) index.push(a, d, b, a, e, d); else index.push(a, b, d, a, d, e); };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const s = v[at(i, j, k)] < 0;
    if (s !== v[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== v[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== v[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  const count = pos.length / 3, nor = new Float32Array(count * 3), col = new Float32Array(count * 3), si = new Uint16Array(count * 4), sw = new Float32Array(count * 4);
  const h = c * 0.35, p = new THREE.Vector3(), nn = new THREE.Vector3(), cc = new THREE.Color(), c2 = new THREE.Color(), bend = o.bend ?? 0.03;
  const bones = Math.max(...blobs.map((b) => b.bone)) + 1, near = new Float32Array(bones);
  for (let i = 0; i < count; i++) {
    p.fromArray(pos, i * 3);
    for (let q = 0; q < 3; q++) {
      const d = f(p.x, p.y, p.z);
      nn.set(f(p.x + h, p.y, p.z) - f(p.x - h, p.y, p.z), f(p.x, p.y + h, p.z) - f(p.x, p.y - h, p.z), f(p.x, p.y, p.z + h) - f(p.x, p.y, p.z - h)).normalize();
      if (q < 2) p.addScaledVector(nn, -Math.max(-c, Math.min(c, d)) * 0.8);
    }
    p.toArray(pos, i * 3); nn.toArray(nor, i * 3);
    near.fill(1e3);
    let bd = 1e3; cc.set(0xffffff);
    for (const b of blobs) {
      if (b.cut) continue;
      const e = roundCone(p.x, p.y, p.z, b);
      if (e < near[b.bone]) near[b.bone] = e;
      if (e < bd) { bd = e; cc.copy(c2.set(b.color ?? 0xffffff)); }
    }
    o.paint?.(p, nn, cc);
    cc.toArray(col, i * 3);
    const m = near.reduce((a, b) => Math.min(a, b)), w = [...near].map((d, b) => [b, Math.max(0, 1 - (d - m) / bend) ** 2] as [number, number]).sort((a, b) => b[1] - a[1]).slice(0, 4), t = w.reduce((a, b) => a + b[1], 0);
    w.forEach(([b, x], q) => { si[i * 4 + q] = b; sw[i * 4 + q] = x / t; });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.setIndex(index);
  return geo;
}
/** Pastille posée sur la forme (œil, bouche…) : épouse la surface vue depuis o dans la direction d. */
export function decal(f: ReturnType<typeof field>, from: P3, yaw: number, pitch: number, w: number, h: number, lift = 0.0015, seg = 8, shape?: (v: number) => [number, number]): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, seg, seg), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch, yaw, 0, 'YXZ')), a = g.attributes.position as THREE.BufferAttribute;
  const d = new THREE.Vector3(0, 0, 1).applyQuaternion(q), p = new THREE.Vector3(), o = new THREE.Vector3(...from), n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < a.count; i++) {
    p.fromBufferAttribute(a, i);
    if (shape) { const [k, m] = shape(p.y / h + 0.5); p.x = p.x * k + m; }
    p.applyQuaternion(q).add(o).addScaledVector(d, 0.4);
    for (let s = 0; s < 40; s++) { const e = f(p.x, p.y, p.z); if (e < 0.0002) break; p.addScaledVector(d, -Math.min(e, 0.05)); }
    p.addScaledVector(d, lift);
    a.setXYZ(i, p.x, p.y, p.z);
    const e = 0.002; p.set(f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z), f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z), f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e)).normalize();
    n.setXYZ(i, p.x, p.y, p.z);
  }
  return g;
}
