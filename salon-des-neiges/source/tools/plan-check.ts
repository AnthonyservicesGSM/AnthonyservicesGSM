import { FOOTPRINTS, gap, KITCHEN, OPENING, SALON, START, WALLS, distanceTo, type Footprint } from '../src/world/layout.ts';

export const PASSAGE = 0.7;

export type Report = { overlaps: string[]; outside: string[]; reachable: Map<string, boolean>; freeRatio: number };

const inRoom = (x: number, z: number, m: number) =>
  (x > SALON.x0 + m && x < SALON.x1 - m && z > SALON.z0 + m && z < SALON.z1 - m) ||
  (x > KITCHEN.x0 + m && x < KITCHEN.x1 - m && z > KITCHEN.z0 + m && z < KITCHEN.z1 - m) ||
  (x >= SALON.x1 - m && x <= KITCHEN.x0 + m && z > OPENING.z0 + m && z < OPENING.z1 - m);

/**
 * Vérifie le plan vu de dessus :
 *  - aucun volume n'en chevauche un autre et rien ne sort des pièces ;
 *  - un disque de 0,70 m de diamètre (le passage minimal) part du point
 *    d'entrée et doit pouvoir atteindre les abords de chaque objet utile.
 */
export function checkPlan(): Report {
  const overlaps: string[] = [];
  const outside: string[] = [];
  const list = FOOTPRINTS.filter((f) => !f.under);
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const g = gap(list[i], list[j]);
      if (g < -1e-6) overlaps.push(`${list[i].label} / ${list[j].label} (${g.toFixed(2)} m)`);
    }
    const f = list[i];
    const [hw, hd] = f.shape === 'cyl' ? [f.w / 2, f.w / 2] : [f.w / 2, f.d / 2];
    const r = f.x < SALON.x1 ? SALON : KITCHEN;
    if (f.x - hw < r.x0 - 1e-6 || f.x + hw > r.x1 + 1e-6 || f.z - hd < r.z0 - 1e-6 || f.z + hd > r.z1 + 1e-6) outside.push(f.label);
    for (const w of WALLS) {
      if (f.x + hw > w[0] + 1e-6 && f.x - hw < w[1] - 1e-6 && f.z + hd > w[4] + 1e-6 && f.z - hd < w[5] - 1e-6 && w[2] < 0.1) outside.push(`${f.label} dans un mur`);
    }
  }

  // Remplissage depuis l'entrée avec un disque de 0,70 m.
  const s = 0.05;
  const r = PASSAGE / 2;
  // le train est au ras du sol : on l'enjambe ; les réservations comptent comme pleines
  const solids: Footprint[] = FOOTPRINTS.filter((f) => f.solid || f.reserved);
  const key = (i: number, j: number) => i * 1000 + j;
  const free = (i: number, j: number) => {
    const x = SALON.x0 + i * s;
    const z = SALON.z0 + j * s;
    return inRoom(x, z, r) && solids.every((f) => distanceTo(f, x, z) >= r - 1e-6);
  };
  const seen = new Set<number>();
  const si = Math.round((START.x - SALON.x0) / s);
  const sj = Math.round((START.z - SALON.z0) / s);
  const queue: [number, number][] = [[si, sj]];
  seen.add(key(si, sj));
  while (queue.length) {
    const [i, j] = queue.pop()!;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = key(i + a, j + b);
      if (i + a < 0 || j + b < 0 || seen.has(k) || !free(i + a, j + b)) continue;
      seen.add(k);
      queue.push([i + a, j + b]);
    }
  }
  const reachable = new Map<string, boolean>();
  for (const f of FOOTPRINTS) {
    let ok = false;
    for (const k of seen) {
      const x = SALON.x0 + Math.floor(k / 1000) * s;
      const z = SALON.z0 + (k % 1000) * s;
      if (distanceTo(f, x, z) < 1.2) { ok = true; break; }
    }
    reachable.set(f.id, ok);
  }
  return { overlaps, outside, reachable, freeRatio: (seen.size * s * s) / (12 * 10 + 3.75 * 6) };
}
