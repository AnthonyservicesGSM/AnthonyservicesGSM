/** Couronne de la porte et plaque « Contacter Teddy ». */
import * as THREE from 'three';
import { PLAQUE, SALON } from './layout.ts';
import { makeProbe, probeAt, probeMat } from './shading.ts';
import { garland } from '../tree/foliage.ts';
import { foliageMaterial } from '../tree/tree.ts';
import { Kit, rng } from '../tree/kit.ts';

export const INSTAGRAM = 'https://www.instagram.com/_teddy_flex';
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function decor(): { group: THREE.Group; statics: THREE.Mesh[] } {
  const group = new THREE.Group(), statics: THREE.Mesh[] = [];
  const r = rng(9);
  const push = (m: THREE.Mesh) => { m.castShadow = m.receiveShadow = true; statics.push(m); group.add(m); };
  // couronne sur la porte d'entrée : feuillage dessiné, petites boules, ruban rose
  {
    const c = V(0, 1.56, SALON.z1 - 0.03), out = V(0, 0, -1), k = new Kit(), probe = makeProbe();
    probeAt(V(0, 1.6, 4.2), probe);
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return V(c.x + Math.cos(a) * 0.19, c.y + Math.sin(a) * 0.19, c.z - 0.03); }), true);
    const pop = [0xe23b3b, 0xffc94a, 0xffffff, 0x7fc4ff, 0xff5fa2];
    for (let i = 0; i < 15; i++) { const p = curve.getPointAt(i / 15), s = 0.017 + r() * 0.012; k.add(new THREE.SphereGeometry(s, 14, 10), pop[i % 5], p.x + (r() - 0.5) * 0.05, p.y + (r() - 0.5) * 0.05, p.z - 0.05); }
    for (const s of [-1, 1]) {
      k.add(new THREE.TorusGeometry(0.05, 0.02, 8, 18).scale(1.2, 0.75, 0.6), 0xff5fa2, c.x + s * 0.06, c.y - 0.19, c.z - 0.1);
      k.add(new THREE.BoxGeometry(0.036, 0.19, 0.007).rotateZ(s * 0.25), 0xe8438a, c.x + s * 0.04, c.y - 0.3, c.z - 0.085);
    }
    k.add(new THREE.SphereGeometry(0.024, 12, 10), 0xffffff, c.x, c.y - 0.19, c.z - 0.11);
    push(new THREE.Mesh(garland(curve, 64, 0.13, out, 5).done(), foliageMaterial(probe, {})));
    push(new THREE.Mesh(k.done(), probeMat({ vertexColors: true, roughness: 0.3 }, probe)));
  }
  // plaque blanche, icône en dégradé, près de la porte
  {
    const c = document.createElement('canvas'); c.width = 512; c.height = 272;
    const x = c.getContext('2d')!;
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 512, 272);
    const g = x.createLinearGradient(200, 150, 312, 40);
    g.addColorStop(0, '#ffc94a'); g.addColorStop(0.5, '#ff5fa2'); g.addColorStop(1, '#0b3cf5');
    x.fillStyle = g; x.beginPath(); x.roundRect(200, 32, 112, 112, 32); x.fill();
    x.lineWidth = 9; x.strokeStyle = '#fff'; x.fillStyle = '#fff';
    x.beginPath(); x.roundRect(220, 52, 72, 72, 21); x.stroke();
    x.beginPath(); x.arc(256, 88, 17, 0, 7); x.stroke();
    x.beginPath(); x.arc(277, 67, 5, 0, 7); x.fill();
    x.fillStyle = '#14183a'; x.textAlign = 'center'; x.font = '800 54px Figtree, system-ui, sans-serif'; x.fillText('Contacter Teddy', 256, 218);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const probe = makeProbe();
    probeAt({ x: PLAQUE.x, y: PLAQUE.y, z: PLAQUE.z - 0.5 }, probe);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.234, 0.014), [0, 1, 2, 3, 4, 5].map((i) => probeMat(i === 5 ? { map: t, roughness: 0.4 } : { color: 0xff5fa2, roughness: 0.4 }, probe)));
    plate.position.set(PLAQUE.x, PLAQUE.y, PLAQUE.z - 0.008);
    push(plate);
  }
  return { group, statics };
}
export function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [t, a] of [[0, 1], [0.08, 0.72], [0.2, 0.34], [0.4, 0.12], [0.7, 0.025], [1, 0]]) g.addColorStop(t, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
