/** Couronne, guirlande du manteau et plaque « Contacter Teddy ». */
import * as THREE from 'three';
import { FIREPLACE, PLAQUE, SALON } from './layout.ts';
import { makeProbe, probeAt, probeMat } from './shading.ts';
import { garland } from '../tree/foliage.ts';
import { foliageMaterial } from '../tree/tree.ts';
import { Kit, rng } from '../tree/kit.ts';

export const INSTAGRAM = 'https://www.instagram.com/_teddy_flex';
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function decor(twig: THREE.Texture): { group: THREE.Group; statics: THREE.Mesh[] } {
  const group = new THREE.Group(), statics: THREE.Mesh[] = [];
  const r = rng(9);
  const berries = (at: THREE.Vector3, out: THREE.Vector3, k: Kit, n: number) => {
    for (let i = 0; i < n; i++) k.add(new THREE.SphereGeometry(0.011, 8, 6), i % 4 === 3 ? 0xd9a441 : 0xa81622, at.x + out.x * 0.05 + (r() - 0.5) * 0.05, at.y + out.y * 0.05 + (r() - 0.5) * 0.05, at.z + out.z * 0.05 + (r() - 0.5) * 0.05);
  };
  const make = (cards: ReturnType<typeof garland>, kit: Kit, at: THREE.Vector3) => {
    const probe = makeProbe();
    probeAt(at, probe);
    const g = new THREE.Mesh(cards.done(), foliageMaterial(twig, probe, {}));
    const b = new THREE.Mesh(kit.done(), probeMat({ vertexColors: true, roughness: 0.3, envMapIntensity: 1.2 }, probe));
    for (const m of [g, b]) { m.castShadow = m.receiveShadow = true; statics.push(m); group.add(m); }
  };
  // couronne sur la porte d'entrée
  {
    const c = V(0, 1.56, SALON.z1 - 0.03), out = V(0, 0, -1), k = new Kit();
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return V(c.x + Math.cos(a) * 0.17, c.y + Math.sin(a) * 0.17, c.z - 0.02); }), true);
    for (let i = 0; i < 9; i++) berries(curve.getPointAt(i / 9), out, k, 4);
    for (const s of [-1, 1]) {
      k.add(new THREE.TorusGeometry(0.05, 0.02, 6, 14).scale(1.2, 0.75, 0.6), 0x8f1522, c.x + s * 0.06, c.y - 0.17, c.z - 0.09);
      k.add(new THREE.BoxGeometry(0.036, 0.19, 0.007).rotateZ(s * 0.25), 0x7c101c, c.x + s * 0.04, c.y - 0.28, c.z - 0.075);
    }
    k.add(new THREE.SphereGeometry(0.024, 10, 8), 0xa81c2b, c.x, c.y - 0.17, c.z - 0.1);
    make(garland(curve, 90, 0.15, out, 5), k, V(0, 1.6, 4.2));
  }
  // guirlande du manteau, drapée en deux vagues
  {
    const x = SALON.x0 + FIREPLACE.d + 0.09, z0 = FIREPLACE.z - 1.16, z1 = FIREPLACE.z + 1.16, out = V(0.9, 0.35, 0).normalize(), k = new Kit();
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => { const t = i / 12; return V(x + 0.02, 1.325 - 0.1 * Math.abs(Math.sin(t * Math.PI * 2)), z0 + (z1 - z0) * t); }));
    for (let i = 1; i < 10; i++) berries(curve.getPointAt(i / 10), out, k, 5);
    make(garland(curve, 130, 0.17, out, 8), k, V(-4.8, 1.3, 1));
  }
  // plaque de laiton près de la porte
  {
    const c = document.createElement('canvas'); c.width = 512; c.height = 272;
    const x = c.getContext('2d')!;
    x.fillStyle = '#c99a48'; x.fillRect(0, 0, 512, 272);
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${r() > 0.5 ? '255,235,180' : '90,60,20'},.05)`; x.fillRect(0, r() * 272, 512, 1); }
    x.strokeStyle = '#4a3210'; x.lineWidth = 4; x.strokeRect(16, 16, 480, 240);
    x.fillStyle = '#33220b'; x.textAlign = 'center'; x.font = '50px Marcellus, Georgia, serif'; x.fillText('Contacter Teddy', 256, 206);
    x.lineWidth = 7; x.strokeStyle = '#33220b';
    x.beginPath(); x.roundRect(212, 52, 88, 88, 24); x.stroke();
    x.beginPath(); x.arc(256, 96, 21, 0, 7); x.stroke();
    x.beginPath(); x.arc(281, 71, 5, 0, 7); x.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const probe = makeProbe();
    probeAt({ x: PLAQUE.x, y: PLAQUE.y, z: PLAQUE.z - 0.5 }, probe);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.012), [0, 1, 2, 3, 4, 5].map((i) => probeMat(i === 5 ? { map: t, roughness: 0.34, metalness: 0.75, envMapIntensity: 1.6 } : { color: 0xb98a3c, roughness: 0.3, metalness: 1 }, probe)));
    plate.position.set(PLAQUE.x, PLAQUE.y, PLAQUE.z - 0.007);
    plate.receiveShadow = true;
    group.add(plate); statics.push(plate);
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
