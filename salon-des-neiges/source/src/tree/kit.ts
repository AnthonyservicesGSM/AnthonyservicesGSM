/** Petite boîte à outils : volumes simples colorés et fusionnés en une seule géométrie. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export class Kit {
  private list: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, rot?: [number, number, number]) {
    if (rot) g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]);
    g.translate(x, y, z);
    const f = g.index ? g : g.setIndex([...Array(g.attributes.position.count).keys()]);
    for (const k of Object.keys(f.attributes)) if (!['position', 'normal', 'uv'].includes(k)) f.deleteAttribute(k);
    const c = new THREE.Color(color), n = f.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    f.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.list.push(f);
    return this;
  }
  done() { return mergeGeometries(this.list)!; }
}
