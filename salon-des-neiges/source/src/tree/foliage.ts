/** Branches dessinées : lames dentelées, repliées en toit, claires au bout et sombres au cœur. */
import * as THREE from 'three';
import { TREE } from '../world/layout.ts';
import { rng } from './kit.ts';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const DARK = new THREE.Color(0x0f6b46), MID = new THREE.Color(0x1f8a55), TIP = new THREE.Color(0x55c98a);
/** contour d'une branche : largeur relative le long de l'axe, dents vers l'avant */
const TEETH = 6;
export class Boughs {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private i: number[] = [];
  /** dir : axe ; up : dos de la branche ; soft : normale d'éclairage ; shade : 0 sombre, 1 clair */
  add(at: THREE.Vector3, dir: THREE.Vector3, up: THREE.Vector3, len: number, width: number, soft: THREE.Vector3, shade = 1, curl = 0.12) {
    const side = dir.clone().cross(up).normalize(), c = new THREE.Color(), b = this.p.length / 3;
    const add = (t: number, s: number, drop: number, light: number) => {
      const q = at.clone().addScaledVector(dir, t * len).addScaledVector(side, s * width).addScaledVector(up, -drop * width - curl * len * (1.2 * t * t - 0.9 * t * t * t));
      const nn = soft.clone().addScaledVector(side, s * 0.75).addScaledVector(up, 0.35).normalize();
      this.p.push(q.x, q.y, q.z); this.n.push(nn.x, nn.y, nn.z);
      c.copy(DARK).lerp(MID, Math.min(1, light * 1.6)).lerp(TIP, Math.max(0, light - 0.55) * 1.7).multiplyScalar(0.45 + 0.55 * shade);
      this.c.push(c.r, c.g, c.b);
    };
    // dos, puis dents gauche et droite
    for (let k = 0; k <= TEETH; k++) add(k / TEETH, 0, 0, 0.1 + (k / TEETH) * 0.75);
    for (const s of [-1, 1]) for (let k = 0; k < TEETH; k++) {
      const t = (k + 0.62) / TEETH, w = Math.sin(Math.PI * (0.2 + 0.72 * t)) ** 0.8;
      add(Math.min(1, t + 0.09), s * w, 0.42 * w, 0.45 + t * 0.55);
      add(Math.min(1, (k + 1) / TEETH), s * w * 0.5, 0.18 * w, 0.2 + t * 0.6);
    }
    for (const s of [0, 1]) {
      const e = b + TEETH + 1 + s * TEETH * 2;
      const tri = (x: number, y: number, z: number) => (s ? this.i.push(x, z, y) : this.i.push(x, y, z));
      for (let k = 0; k < TEETH; k++) { const inner = k ? e + k * 2 - 1 : b; tri(b + k, b + k + 1, e + k * 2 + 1); tri(b + k, e + k * 2 + 1, e + k * 2); if (k) tri(b + k, e + k * 2, inner); }
    }
  }
  /** Jupe dentelée : cache le tronc et remplit le cœur du sapin. */
  skirt(y0: number, y1: number, r0: number, r1: number, teeth: number, turn: number, shade: number) {
    const b = this.p.length / 3, c = new THREE.Color();
    for (let i = 0; i <= teeth * 2; i++) {
      const a = turn + (i / (teeth * 2)) * Math.PI * 2, out = i % 2, x = Math.cos(a), z = Math.sin(a), l = Math.hypot(0.8, 0.6);
      for (const [r, y, k] of [[r1, y1, 0.05], [r0 * (out ? 1 : 0.84), y0 + (out ? 0 : 0.07), out ? 0.62 : 0.4]]) {
        this.p.push(x * r, y, z * r); this.n.push((x * 0.8) / l, 0.6 / l, (z * 0.8) / l);
        c.copy(DARK).lerp(MID, k * 1.6).multiplyScalar(shade); this.c.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < teeth * 2; i++) { const k = b + i * 2; this.i.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    return g;
  }
}
const Y0 = 0.62;
/** Rayon du sapin à une hauteur donnée. */
export const treeRadius = (y: number) => (y >= TREE.h ? 0 : (TREE.r - 0.04) * Math.min(1, ((TREE.h - y) / (TREE.h - Y0 - 0.1)) ** 0.88));

/** Sapin généreux : des étages de branches qui se recouvrent. density 1 = celui du salon. */
export function firGeometry(density = 1, seed = 3): THREE.BufferGeometry {
  const r = rng(seed), out = new Boughs(), tiers = Math.round(17 * Math.sqrt(density));
  for (let k = 0; k < tiers; k++) {
    const f = k / (tiers - 1), y = Y0 + 0.1 + (TREE.h - 0.3 - Y0) * (1 - (1 - f) ** 1.12), R = treeRadius(y) * 1.03 + 0.03;
    const n = Math.max(5, Math.round((5 + R * 17) * density));
    for (let i = 0; i < n; i++) {
      const a = ((i + (k % 2) / 2 + (r() - 0.5) * 0.35) / n) * Math.PI * 2, L = R * (0.93 + r() * 0.13), o = V(Math.cos(a), 0, Math.sin(a));
      const pitch = -0.42 + f * 0.5 + (r() - 0.5) * 0.14, dir = o.clone().multiplyScalar(Math.cos(pitch)).add(V(0, Math.sin(pitch), 0)).normalize();
      const up = V(0, 1, 0).addScaledVector(dir, -dir.y).normalize().applyAxisAngle(dir, (r() - 0.5) * 0.5);
      out.add(V(0, y + 0.2 * R + (r() - 0.5) * 0.06, 0).addScaledVector(o, L * 0.06), dir, up, L * 0.96, (0.16 + 0.1 * R) / Math.sqrt(density), o.clone().multiplyScalar(0.75).add(V(0, 0.55, 0)).normalize(), 0.8 + r() * 0.2, -0.1);
    }
  }
  const rows = Math.round(12 * Math.sqrt(density));
  for (let k = 0; k < rows; k++) {
    const y = Y0 + (TREE.h - 0.3 - Y0) * (k / rows), up = Math.min(TREE.h - 0.12, y + ((TREE.h - Y0) / rows) * 1.75);
    out.skirt(y, up, treeRadius(y) * 0.88, treeRadius(up) * 0.5, Math.max(7, Math.round((8 + treeRadius(y) * 13) * Math.sqrt(density))), k * 1.3, 0.78);
  }
  // flèche du sommet
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, o = V(Math.cos(a), 0, Math.sin(a)); out.add(V(0, TREE.h - 0.42, 0), o.clone().multiplyScalar(0.28).add(V(0, 1, 0)).normalize(), o.clone().add(V(0, -0.28, 0)).normalize(), 0.4, 0.07, o.clone().add(V(0, 0.5, 0)).normalize(), 1, 0.02); }
  return out.done();
}
/** Guirlande végétale le long d'une courbe. */
export function garland(c: THREE.Curve<THREE.Vector3>, n: number, size: number, out: THREE.Vector3, seed: number, boughs = new Boughs()) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const t = i / n, p = c.getPointAt(t), tan = c.getTangentAt(t).multiplyScalar(i % 2 ? 1 : -1);
    const rad = tan.clone().cross(out).normalize().applyAxisAngle(tan, r() * Math.PI * 2);
    if (rad.dot(out) < -0.2) rad.addScaledVector(out, -2 * rad.dot(out));
    const dir = tan.clone().addScaledVector(rad, 0.5 + r() * 0.5).normalize(), up = out.clone().addScaledVector(dir, -out.dot(dir)).normalize();
    boughs.add(p, dir, up, size * (0.8 + r() * 0.4), size * 0.28, rad.clone().add(out).normalize(), 0.6 + r() * 0.4);
  }
  return boughs;
}
