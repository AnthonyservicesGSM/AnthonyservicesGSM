/** Provisions et accessoires de la cuisine, en volumes colorés. Base à y = 0, face vers -X (le joueur). */
import * as THREE from 'three';
import { Kit } from '../tree/kit.ts';
import type { ItemId } from './state.ts';

const W = 0xfafafa, BLUE = 0x0b3cf5, PINK = 0xff5fa2, RED = 0xe23b3b, GREEN = 0x1f8a55, GOLD = 0xffc94a, INK = 0x1b1d2b, BROWN = 0x7a4326, ORANGE = 0xff8a2e;
const lathe = (p: [number, number][], seg = 32) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), seg);
/** pot aux bords arrondis */
const can = (r: number, h: number, b = 0.012) => lathe([[0, 0], [r - b, 0], [r - b * 0.3, b * 0.3], [r, b], [r, h - b], [r - b * 0.3, h - b * 0.3], [r - b, h], [0, h]]);
const ball = (r: number) => new THREE.SphereGeometry(r, 14, 10);
const cyl = (a: number, b: number, h: number, s = 24) => new THREE.CylinderGeometry(a, b, h, s);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z, 1, 1, 1);
/** disque dessiné sur la face d'un objet rond de rayon r */
const badge = (k: Kit, r: number, y: number, s: number, color: number, z = 0) => k.add(cyl(s, s, 0.004, 20).rotateZ(Math.PI / 2), color, -r - 0.0005, y, z);
export const CUP = { r: 0.044, h: 0.092 };
const cup = (c: number) => {
  const k = new Kit(), { r, h } = CUP;
  k.add(lathe([[0, 0], [r * 0.72, 0], [r * 0.86, 0.006], [r, 0.03], [r, h - 0.003], [r - 0.0025, h], [r - 0.006, h - 0.003], [r - 0.007, 0.03], [r * 0.7, 0.01], [0, 0.009]], 36), c);
  k.add(new THREE.TorusGeometry(0.024, 0.0062, 10, 20).scale(0.85, 1.05, 1), c, 0, h * 0.52, r + 0.012, [0, Math.PI / 2, 0]);
  // un flocon blanc
  for (let i = 0; i < 3; i++) k.add(box(0.003, 0.034, 0.0045).rotateX((i * Math.PI) / 3), W, -r - 0.0004, h * 0.5, 0);
  return k;
};
export function itemGeometry(id: ItemId): THREE.BufferGeometry {
  const k = new Kit();
  switch (id) {
    case 'cup-blue': return cup(BLUE).done();
    case 'cup-pink': return cup(PINK).done();
    case 'cup-gold': return cup(GOLD).done();
    case 'choco': // boîte à chocolat, et un carré sur l'étiquette
      k.add(can(0.058, 0.15), BROWN).add(can(0.0605, 0.028, 0.008), GOLD, 0, 0.142, 0).add(cyl(0.0588, 0.0588, 0.07, 32), 0xfff1dc, 0, 0.07, 0);
      for (const y of [0, 1]) for (const z of [0, 1]) k.add(box(0.006, 0.02, 0.02), BROWN, -0.0595, 0.059 + y * 0.0225, -0.0112 + z * 0.0225);
      return k.done();
    case 'sugar':
      k.add(can(0.05, 0.1), W).add(can(0.052, 0.024, 0.007), PINK, 0, 0.1, 0).add(ball(0.013), PINK, 0, 0.131, 0);
      for (const [y, z, a] of [[0.035, -0.012, 0.2], [0.035, 0.013, -0.2], [0.057, 0, 0.5]]) k.add(box(0.012, 0.02, 0.02).rotateX(a), 0xbfe3ff, -0.05, y, z);
      return k.done();
    case 'marsh': // bocal de guimauves roses et blanches
      k.add(can(0.052, 0.12), 0xffe3ee).add(can(0.054, 0.024, 0.007), BLUE, 0, 0.12, 0);
      for (let i = 0; i < 12; i++) { const a = Math.PI + ((i % 4) - 1.5) * 0.48, y = 0.022 + Math.floor(i / 4) * 0.032; k.add(cyl(0.012, 0.012, 0.02, 12).rotateZ(i % 2 ? 0.6 : 1.3).rotateY(-a), i % 3 ? W : PINK, Math.cos(a) * 0.046, y, Math.sin(a) * 0.046); }
      return k.done();
    case 'milk': { // brique de lait à toit bleu
      const s = 0.036;
      k.add(box(s * 2, 0.15, s * 2), W, 0, 0.075, 0).add(box(s * 2 + 0.001, 0.045, s * 2 + 0.001), 0x7fc4ff, 0, 0.0225, 0);
      const roof = new THREE.CylinderGeometry(s * 1.4142, s * 1.4142, s * 2, 3, 1); roof.rotateX(Math.PI / 2).scale(0.82, 0.62, 1);
      k.add(roof.rotateZ(Math.PI), BLUE, 0, 0.162, 0).add(box(0.008, 0.024, s * 2), BLUE, 0, 0.193, 0).add(cyl(0.0125, 0.0125, 0.014, 16).rotateZ(0.9), RED, -0.026, 0.172, 0);
      badge(k, s, 0.095, 0.021, BLUE); badge(k, s + 0.001, 0.095, 0.012, W);
      return k.done();
    }
    case 'catfood': { // sachet bleu à patte blanche
      const g = box(0.09, 0.24, 0.17).toNonIndexed(), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setX(i, p.getX(i) * 0.3);
      g.computeVertexNormals();
      k.add(g, BLUE, 0, 0.12, 0).add(box(0.032, 0.026, 0.172), GOLD, 0, 0.247, 0);
      const t = 0.21; // pente de la face
      const on = (y: number, z: number, r: number) => k.add(cyl(r, r, 0.004, 18).rotateZ(Math.PI / 2 - t * 0.6), W, -0.0455 + y * 0.133, y, z);
      on(0.1, 0, 0.026); on(0.142, -0.03, 0.0115); on(0.15, -0.0105, 0.0125); on(0.15, 0.0105, 0.0125); on(0.142, 0.03, 0.0115);
      return k.done();
    }
    case 'carrots':
      for (const [z, a, l] of [[-0.036, 0.16, 0.17], [0, 0, 0.19], [0.036, -0.16, 0.165]]) {
        k.add(new THREE.ConeGeometry(0.02, l, 14).rotateZ(Math.PI / 2 - 0.02), ORANGE, -l / 2 + 0.05, 0.02, z, [0, a, 0]).add(ball(0.0195).scale(0.7, 1, 1), ORANGE, 0.052, 0.022, z * 1.0 + a * 0.02);
        for (const q of [-1, 0, 1]) k.add(new THREE.ConeGeometry(0.009, 0.085, 7).rotateZ(-Math.PI / 2 + 0.25), GREEN, 0.095, 0.032 + (q ? 0 : 0.008), z + q * 0.012, [0, q * 0.25, 0]);
      }
      return k.add(new THREE.TorusGeometry(0.044, 0.004, 6, 20).scale(1, 0.5, 1).rotateY(Math.PI / 2), PINK, 0.03, 0.021, 0).done();
    case 'buttons': // coupelle dorée et boutons noirs
      k.add(lathe([[0, 0.004], [0.04, 0.004], [0.052, 0.012], [0.056, 0.028], [0.053, 0.028], [0.047, 0.014], [0, 0.009]]), GOLD);
      for (const [x, z, a] of [[-0.018, -0.016, 0.3], [0.02, -0.004, -0.25], [-0.008, 0.022, 0.15], [0.004, 0.002, 0.5]]) { const b = lathe([[0, 0], [0.014, 0], [0.017, 0.003], [0.017, 0.006], [0.014, 0.0075], [0.011, 0.0055], [0, 0.0055]], 20).rotateX(a); k.add(b, INK, x, 0.012 + Math.abs(a) * 0.022, z); for (const q of [-1, 1]) k.add(cyl(0.0022, 0.0022, 0.0012, 8).rotateX(a), GOLD, x + q * 0.0045, 0.0185 + Math.abs(a) * 0.022, z); }
      return k.done();
    case 'scarf': // écharpe rayée, roulée
      for (let i = 0; i < 5; i++) k.add(new THREE.TorusGeometry(0.014 + i * 0.0165, 0.0095, 8, 30).rotateX(Math.PI / 2).scale(1, 3.1, 1), i % 2 ? W : RED, 0, 0.0295, 0);
      k.add(box(0.13, 0.012, 0.055), RED, -0.05, 0.065, 0.02).add(box(0.026, 0.0125, 0.056), W, -0.085, 0.065, 0.02);
      for (let i = 0; i < 5; i++) k.add(box(0.03, 0.006, 0.006), W, -0.13, 0.062, 0 + i * 0.01);
      return k.done();
    case 'hat': // haut-de-forme à ruban rouge
      return k.add(lathe([[0, 0], [0.108, 0], [0.114, 0.006], [0.108, 0.013], [0.07, 0.013], [0.066, 0.02], [0.07, 0.112], [0.066, 0.118], [0, 0.118]], 36), INK).add(cyl(0.0688, 0.0672, 0.028, 36), RED, 0, 0.031, 0).add(box(0.006, 0.02, 0.026), GOLD, -0.0685, 0.031, 0).done();
  }
}
/** hauteur du centre de l'objet : là où les mains le tiennent */
export const GRIP: Record<ItemId, number> = { 'cup-blue': 0.05, 'cup-pink': 0.05, 'cup-gold': 0.05, choco: 0.08, sugar: 0.06, marsh: 0.07, milk: 0.09, catfood: 0.12, carrots: 0.02, buttons: 0.015, scarf: 0.03, hat: 0.03 };
/** place de chaque chose dans son rangement ; y compté depuis l'étagère */
export const HOMES: Record<ItemId, { x: number; z: number; up: boolean }> = {
  'cup-blue': { x: 9.82, z: 2.46, up: false }, 'cup-pink': { x: 9.82, z: 2.76, up: false }, 'cup-gold': { x: 9.82, z: 3.06, up: false },
  choco: { x: 9.83, z: 0.27, up: false }, sugar: { x: 9.83, z: 0.54, up: false }, marsh: { x: 9.83, z: 0.8, up: false },
  milk: { x: 9.66, z: 4.52, up: false }, carrots: { x: 9.64, z: 4.77, up: false }, catfood: { x: 9.66, z: -0.7, up: false },
  buttons: { x: 9.76, z: 3.82, up: false }, scarf: { x: 9.55, z: 3.9, up: false }, hat: { x: 9.7, z: 4.13, up: false },
};
