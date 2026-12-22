/** Aiguilles en volume : rameaux photographiés, posés un à un sur des branches. */
import * as THREE from 'three';
import { TREE } from '../world/layout.ts';
import { rng } from './kit.ts';

/** rameaux de l'atlas : u0, v haut, u1, v bas, u de la tige */
const SPRIGS = [[0.31, 0.395, 0.65, 0.78, 0.483], [0.63, 0.45, 0.96, 0.835, 0.79], [0.65, 0.04, 0.94, 0.37, 0.81], [0.19, 0.045, 0.43, 0.315, 0.306]];
const UP = new THREE.Vector3(0, 1, 0);

export class Cards {
  private p: number[] = []; private n: number[] = []; private u: number[] = []; private c: number[] = []; private i: number[] = [];
  /** dir : axe du rameau ; side : sa largeur ; soft : normale d'éclairage ; ao : 0 à 1 */
  add(k: number, at: THREE.Vector3, dir: THREE.Vector3, side: THREE.Vector3, len: number, soft: THREE.Vector3, ao: number, tip = 1) {
    const s = SPRIGS[k % SPRIGS.length];
    const w = (len * (s[2] - s[0])) / (s[3] - s[1]), stem = (s[4] - s[0]) / (s[2] - s[0]);
    const b = this.p.length / 3;
    const cn = dir.clone().cross(side).normalize();
    if (cn.dot(soft) < 0) cn.negate();
    const nn = soft.clone().multiplyScalar(0.75).addScaledVector(cn, 0.35).normalize();
    for (const [a, l] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const q = at.clone().addScaledVector(side, (a - stem) * w).addScaledVector(dir, l * len);
      this.p.push(q.x, q.y, q.z); this.n.push(nn.x, nn.y, nn.z);
      this.u.push(s[0] + (s[2] - s[0]) * a, s[3] + (s[1] - s[3]) * l);
      const k2 = ao + (tip - ao) * l * 0.5;
      this.c.push(k2, k2, k2);
    }
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    return g;
  }
}
const Y0 = 0.62;
/** Rayon du sapin à une hauteur donnée. */
export const treeRadius = (y: number) => (y >= TREE.h ? 0 : (TREE.r - 0.04) * Math.min(1, ((TREE.h - y) / (TREE.h - Y0 - 0.1)) ** 0.88));

export function firGeometry(boughs: number, seed = 3, density = 1): THREE.BufferGeometry {
  const r = rng(seed), out = new Cards();
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  for (let i = 0; i < boughs; i++) {
    const f = ((i + 0.5) / boughs) ** 0.62;
    const y = TREE.h - 0.1 - (TREE.h - 0.1 - Y0) * f + (r() - 0.5) * 0.12;
    const az = i * 2.399963 + (r() - 0.5) * 0.7;
    const L = Math.max(0.14, treeRadius(y) * (0.84 + r() * 0.2));
    const pitch = 0.62 - f * 0.95 + (r() - 0.5) * 0.22;
    const out0 = v(Math.cos(az), 0, Math.sin(az));
    const n = Math.max(2, Math.round((2 + L * 7) * density));
    const s = 0.3 + 0.16 * L;
    for (let k = 0; k < n; k++) {
      const a = n === 1 ? 1 : k / (n - 1);
      const along = 0.2 + 0.8 * a - s / L * 0.6;
      const d = Math.max(0.02, along * L);
      const droop = Math.sin(pitch) - a * a * 0.16;
      const at = out0.clone().multiplyScalar(d * Math.cos(pitch)).add(v(0, y + d * Math.sin(pitch) - a * a * 0.05 * L, 0));
      const yaw = k === n - 1 ? 0 : (k % 2 ? 1 : -1) * (0.45 + r() * 0.35);
      const dir = out0.clone().applyAxisAngle(UP, yaw).add(v(0, droop * 0.8 + 0.05, 0)).normalize();
      const side = dir.clone().cross(UP).normalize().applyAxisAngle(dir, (r() - 0.5) * 1.9);
      const soft = out0.clone().multiplyScalar(0.8).add(v(0, 0.45, 0)).normalize();
      const depth = Math.min(1, (d + s * 0.5) / Math.max(0.25, treeRadius(y)));
      out.add(Math.floor(r() * 4), at, dir, side, s, soft, 0.16 + 0.84 * depth ** 1.6);
    }
  }
  return out.done();
}
/** Guirlande végétale le long d'une courbe. */
export function garland(c: THREE.Curve<THREE.Vector3>, n: number, size: number, out: THREE.Vector3, seed: number, cards = new Cards()) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const t = i / n, p = c.getPointAt(t), tan = c.getTangentAt(t).multiplyScalar(i % 2 ? 1 : -1);
    const roll = r() * Math.PI * 2;
    const rad = tan.clone().cross(out).normalize().applyAxisAngle(tan, roll);
    if (rad.dot(out) < -0.2) rad.addScaledVector(out, -2 * rad.dot(out));
    const dir = tan.clone().addScaledVector(rad, 0.45 + r() * 0.4).normalize();
    const side = dir.clone().cross(rad).normalize().applyAxisAngle(dir, (r() - 0.5) * 1.2);
    cards.add(Math.floor(r() * 4), p, dir, side, size * (0.75 + r() * 0.5), rad.clone().add(out).normalize(), 0.55 + r() * 0.45);
  }
  return cards;
}
