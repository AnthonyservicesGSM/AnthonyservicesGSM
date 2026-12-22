// Coordonnées « de couture » : où se trouve un point sur le corps au repos (torse ou bras), pour peindre les tissus.
import * as THREE from 'three';
export function couture(os) {
  const cotes = ['Left', 'Right'].map((c) => ({ s: c === 'Left' ? 1 : -1, a: os(c + 'Arm'), b: os(c + 'ForeArm'), c: os(c + 'Hand') }));
  const p = new THREE.Vector3(), t = new THREE.Vector3(), r = new THREE.Vector3();
  const centre = os('Spine1');
  /** { bras, s: distance le long du membre, u: distance autour, main } ; sur le torse s = hauteur */
  return (P) => {
    p.fromArray(P);
    const m = p.x > 0 === cotes[0].a.x > 0 ? cotes[0] : cotes[1];
    const haut = p.clone().sub(m.a).dot(t.copy(m.b).sub(m.a).normalize()), la = m.a.distanceTo(m.b);
    const [o, bout, d0] = haut < la ? [m.a, m.b, 0] : [m.b, m.c, la];
    t.copy(bout).sub(o).normalize();
    r.copy(p).sub(o);
    const s = r.dot(t), d = r.addScaledVector(t, -s).length();
    const avant = new THREE.Vector3(0, 0, 1).addScaledVector(t, -t.z).normalize(), cote = t.clone().cross(avant);
    const fin = m.b.distanceTo(m.c), bras = (haut > 0.07 && d < 0.1) || (haut > la && d < 0.15);
    if (bras) return { bras: true, s: d0 + s, u: Math.atan2(r.dot(cote), r.dot(avant)) * 0.055, fin: la + fin, main: haut >= la && s > fin };
    return { bras: false, s: p.y, u: Math.atan2(p.x, p.z - centre.z) * 0.155, fin: 0, main: false };
  };
}
export const bruit = (x, y, z) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };
export const rvb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mel = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
