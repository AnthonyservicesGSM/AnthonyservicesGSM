/** Chemins du chat : une grille sur le plan de la maison, jamais à travers un meuble. Sans 3D. */
import { BAY, distanceTo, FOOTPRINTS, KITCHEN, OPENING, SALON, TERRACE, TRAIN, WALL, type Footprint } from '../world/layout.ts';

export type Point = { x: number; z: number };
export const CAT_R = 0.2;
const S = 0.1, X0 = SALON.x0, Z0 = -11.8, NX = Math.round((KITCHEN.x1 - X0) / S) + 1, NZ = Math.round((SALON.z1 - Z0) / S) + 1;
/** la porte du jardin est-elle ouverte ? le chat ne la pousse pas */
let doorOpen = false;
export const setDoor = (open: boolean) => { if (open !== doorOpen) { doorOpen = open; grid = null; } };
export const doorIsOpen = () => doorOpen;
const inside = (x: number, z: number, m: number) =>
  (x > SALON.x0 + m && x < SALON.x1 - m && z > SALON.z0 + m && z < SALON.z1 - m) ||
  (x > KITCHEN.x0 + m && x < KITCHEN.x1 - m && z > KITCHEN.z0 + m && z < KITCHEN.z1 - m) ||
  (x > SALON.x0 + m && x < KITCHEN.x1 - m && z > Z0 + m && z < SALON.z0 - WALL - m) ||
  (doorOpen && x > BAY.doorX0 + 0.08 + m && x < BAY.doorX1 - m && z >= SALON.z0 - WALL - m && z <= SALON.z0 + m) ||
  (x >= SALON.x1 - m && x <= KITCHEN.x0 + m && z > OPENING.z0 + m && z < OPENING.z1 - m);
// le train tourne autour du sapin : le chat contourne toute la voie
const OBSTACLES: Footprint[] = FOOTPRINTS.filter((f) => f.solid || f.reserved).map((f) => (f.id === 'tree' ? { ...f, w: TRAIN.r * 2 + 0.24 } : f));
for (const x of [TERRACE.x0 + 0.3, 1.9, TERRACE.x1 - 0.3]) OBSTACLES.push({ id: 'lantern', label: 'Lanterne', shape: 'cyl', x, z: TERRACE.z0 + 0.3, w: 0.28, d: 0.28, h: 0.4, solid: true });
/** un chat peut-il se tenir ici ? */
export const free = (x: number, z: number, r = CAT_R) => inside(x, z, r) && OBSTACLES.every((f) => distanceTo(f, x, z) >= r);
let grid: Uint8Array | null = null;
const cells = () => {
  if (grid) return grid;
  grid = new Uint8Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) grid[i + j * NX] = +free(X0 + i * S, Z0 + j * S);
  return grid;
};
export type Disc = Point & { r: number };
const clear = (x: number, z: number, d: Disc | null) => !d || Math.hypot(x - d.x, z - d.z) >= d.r;
/** ligne droite libre de a à b */
export function straight(a: Point, b: Point, avoid: Disc | null = null) {
  const l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(l / 0.05);
  for (let i = 0; i <= n; i++) { const x = a.x + ((b.x - a.x) * i) / Math.max(1, n), z = a.z + ((b.z - a.z) * i) / Math.max(1, n); if (!free(x, z) || !clear(x, z, avoid)) return false; }
  return true;
}
/** case libre la plus proche */
export function nearest(p: Point, avoid: Disc | null = null, max = 1.6): Point | null {
  const g = cells();
  let best: Point | null = null, bd = max;
  const ci = Math.round((p.x - X0) / S), cj = Math.round((p.z - Z0) / S), n = Math.ceil(max / S);
  for (let j = Math.max(0, cj - n); j <= Math.min(NZ - 1, cj + n); j++) for (let i = Math.max(0, ci - n); i <= Math.min(NX - 1, ci + n); i++) {
    if (!g[i + j * NX]) continue;
    const x = X0 + i * S, z = Z0 + j * S, d = Math.hypot(x - p.x, z - p.z);
    if (d < bd && clear(x, z, avoid)) { bd = d; best = { x, z }; }
  }
  return best;
}
/** Plus court chemin (A*), lissé ; null si rien ne mène au but. */
export function path(from: Point, to: Point, avoid: Disc | null = null): Point[] | null {
  const g = cells(), a = nearest(from, null), b = nearest(to, avoid);
  if (!a || !b) return null;
  const idx = (p: Point) => Math.round((p.x - X0) / S) + Math.round((p.z - Z0) / S) * NX, start = idx(a), goal = idx(b), gi = goal % NX, gj = Math.floor(goal / NX);
  const cost = new Float32Array(NX * NZ).fill(Infinity), prev = new Int32Array(NX * NZ).fill(-1), done = new Uint8Array(NX * NZ);
  const heap: [number, number][] = [], push = (c: number, i: number) => { let k = heap.push([c, i]) - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], end = heap.pop()!; if (heap.length) { heap[0] = end; let k = 0; for (;;) { let m = k; for (const c of [2 * k + 1, 2 * k + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top[1]; };
  const h = (i: number) => { const dx = Math.abs((i % NX) - gi), dz = Math.abs(Math.floor(i / NX) - gj); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  cost[start] = 0; push(h(start), start);
  while (heap.length) {
    const c = pop();
    if (c === goal) break;
    if (done[c]) continue;
    done[c] = 1;
    const ci = c % NX, cj = Math.floor(c / NX);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const i = ci + di, j = cj + dj, n = i + j * NX;
      if (i < 0 || j < 0 || i >= NX || j >= NZ || !g[n] || done[n]) continue;
      if (di && dj && (!g[ci + di + cj * NX] || !g[ci + (cj + dj) * NX])) continue;
      const x = X0 + i * S, z = Z0 + j * S;
      // déjà contre le joueur : on a le droit de s'en éloigner
      if (!clear(x, z, avoid) && Math.hypot(x - avoid!.x, z - avoid!.z) <= Math.hypot(X0 + ci * S - avoid!.x, Z0 + cj * S - avoid!.z)) continue;
      const w = cost[c] + Math.hypot(di, dj);
      if (w < cost[n]) { cost[n] = w; prev[n] = c; push(w + h(n), n); }
    }
  }
  if (start !== goal && prev[goal] < 0) return null;
  const raw: Point[] = [];
  for (let c = goal; c >= 0; c = prev[c]) raw.unshift({ x: X0 + (c % NX) * S, z: Z0 + Math.floor(c / NX) * S });
  const out = [raw[0]];
  for (let i = 0; i < raw.length - 1;) { let j = raw.length - 1; while (j > i + 1 && !straight(raw[i], raw[j], avoid)) j--; out.push(raw[j]); i = j; }
  return out;
}
