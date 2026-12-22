import * as THREE from 'three';
/** Hasard reproductible : la maison est identique à chaque visite. */
export function hasard(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const borner = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const doux = (t: number) => t * t * (3 - 2 * t);
export const amortir = (a: number, b: number, vitesse: number, dt: number) => a + (b - a) * (1 - Math.exp(-vitesse * dt));
export const ecartAngle = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Donne une couleur uniforme à une géométrie (attribut color) pour pouvoir tout fusionner. */
export function teinter(g: THREE.BufferGeometry, couleur: THREE.ColorRepresentation, metal = 0, rugosite = 0.6): THREE.BufferGeometry {
  const c = new THREE.Color(couleur);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  const mr = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    col.set([c.r, c.g, c.b], i * 3);
    mr.set([metal, rugosite], i * 2);
  }
  const s = g.index ? g.toNonIndexed() : g;
  if (s !== g) return teinter(s, couleur, metal, rugosite);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('mr', new THREE.BufferAttribute(mr, 2));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'mr'].includes(k)) g.deleteAttribute(k);
  return g;
}
/** Matière unique pour les objets peints par sommet : couleur + métal + rugosité par sommet (1 seul draw call). */
export function matierePeinte(params: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1, ...params });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 mr; varying vec2 vMr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMr = mr;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vMr;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * vMr.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * vMr.x;');
  };
  m.customProgramCacheKey = () => 'peinte';
  return m;
}
export const place = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry =>
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
