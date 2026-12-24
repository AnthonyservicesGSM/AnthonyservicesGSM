/** Mobilier du salon : tout est construit ici, en volumes simples et colorés. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BAY, byId, DOOR, KITCHEN, PIANO, RUGS, SALON, SOFA, SPEAKERS, STATION, STORES, TABLE, TRAIN, TREE } from '../src/world/layout.ts';
import { cyl, put, rng, slab, V } from './geo.ts';

const PI = Math.PI;
export const C = {
  white: 0xfbfbfd, cream: 0xf6f1e7, off: 0xefebe2, grey: 0xc9ccd8, ink: 0x1b1d2b, blue: 0x0b3cf5, sky: 0x7fc4ff, pink: 0xff5fa2, blush: 0xffc2da,
  red: 0xe23b3b, green: 0x1f8a55, mint: 0x86d9b0, gold: 0xffc94a, orange: 0xff9142, lilac: 0xb9a2ff,
};
const POP = [C.blue, C.pink, C.gold, C.green, C.red, C.sky, C.lilac, C.mint];
const turn = (y: number) => new THREE.Matrix4().makeRotationY(y);
const smooth = (g: THREE.BufferGeometry, a = 0.7) => toCreasedNormals(g, a);

/** Cylindre aux bords arrondis, base à y = 0. */
export const puck = (r: number, h: number, b: number, seg = 40, r0 = r) => {
  const p: [number, number][] = [[0.0001, 0], [r0 - b, 0]];
  for (let i = 1; i <= 4; i++) { const a = (i / 4) * PI / 2; p.push([r0 - b + Math.sin(a) * b, b - Math.cos(a) * b]); }
  for (let i = 0; i <= 4; i++) { const a = (i / 4) * PI / 2; p.push([r - b + Math.cos(a) * b, h - b + Math.sin(a) * b]); }
  p.push([0.0001, h]);
  return smooth(new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), seg), 0.9);
};
/** Plaque aux coins ronds posée à plat, base à y = 0 ; w selon X, d selon Z. */
const plate = (w: number, d: number, h: number, r: number, b = 0.008) => {
  const s = new THREE.Shape(), [x, y] = [w / 2 - b, d / 2 - b];
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -PI / 2, 0, false); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, PI / 2, false);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, PI / 2, PI, false); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, PI, PI * 1.5, false);
  return smooth(new THREE.ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 10 }).rotateX(-PI / 2).translate(0, b, 0));
};
const ball = (r: number, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);
/** Tracé fermé, à plat contre un mur sud (face au nord). */
const flatOn = (mat: string, s: THREE.Shape, x: number, y: number, z: number, color: number) => put(mat, new THREE.ShapeGeometry(s, 24).rotateY(PI), x, y, z, { color });

/** Coussin gonflé. */
const pillow = (color: number, x: number, y: number, z: number, s: number, e: THREE.Euler) => {
  const n = 12, P: number[] = [], I: number[] = [];
  for (const side of [1, -1]) for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const u = (i / n) * 2 - 1, v = (j / n) * 2 - 1;
    const pinch = 1 - 0.09 * (u * u * (1 - v * v) + v * v * (1 - u * u));
    P.push(u * pinch * s, v * pinch * s, side * s * 0.4 * Math.pow(Math.max(0, (1 - u ** 4) * (1 - v ** 4)), 0.42));
  }
  const N = (n + 1) ** 2;
  for (let k = 0; k < 2; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = k * N + j * (n + 1) + i;
    if (k) I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); else I.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I); g.computeVertexNormals();
  put('soft', g, x, y, z, { color, m: new THREE.Matrix4().makeRotationFromEuler(e) });
};

/** Plante : longues feuilles courbes dans un pot rond. */
function plant(x: number, z: number, pot: number, seed: number, s = 1) {
  const r = rng(seed);
  put('gloss', puck(0.2 * s, 0.34 * s, 0.03, 32, 0.15 * s), x, 0, z, { color: pot });
  put('paint', cyl(0.18 * s, 0.18 * s, 0.01, 24), x, 0.335 * s, z, { color: 0x6b4a3a });
  const dark = new THREE.Color(0x12633f), light = new THREE.Color(0x4fc98a), c = new THREE.Color();
  for (let k = 0; k < 15; k++) {
    const a = k * 2.399963 + r() * 0.4, inner = k / 15, L = (0.62 + inner * 0.42 + r() * 0.12) * s, lean = 0.95 - inner * 0.75, w = (0.085 + r() * 0.025) * s, n = 8;
    const P: number[] = [], K: number[] = [], I: number[] = [];
    const out = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a));
    for (let i = 0; i <= n; i++) {
      const t = i / n, ang = PI / 2 - lean * (0.25 + t * 1.15), h = t * L;
      const p = V(x, 0.33 * s, z).addScaledVector(out, 0.05 * s + Math.cos(ang) * h * 0.72).add(V(0, Math.sin(PI / 2 - lean * (0.2 + t * 0.75)) * h, 0));
      const ww = w * Math.sin(PI * Math.min(1, 0.1 + t * 0.9)) ** 0.75;
      for (const q of [-1, 0, 1]) { const v = p.clone().addScaledVector(side, q * ww).add(V(0, q ? ww * 0.35 : 0, 0)); P.push(v.x, v.y, v.z); c.copy(dark).lerp(light, 0.15 + t * 0.6 + (q ? 0.12 : 0)); K.push(c.r, c.g, c.b); }
      if (i < n) for (const q of [0, 1]) { const b = i * 3 + q; I.push(b, b + 3, b + 1, b + 1, b + 3, b + 4); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
    g.setIndex(I); g.computeVertexNormals();
    put('soft', g);
  }
}
const star = (r0: number, r1: number) => { const s = new THREE.Shape(); for (let i = 0; i <= 10; i++) { const a = (i / 10) * PI * 2 + PI / 2, r = i % 2 ? r1 : r0; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } return s; };

/** Un objet coloré posé sur une étagère, face à -X. */
function trinket(k: number, x: number, y: number, z: number, room: number, r: () => number) {
  const c = POP[Math.floor(r() * POP.length)], d = POP[Math.floor(r() * POP.length)];
  if (k === 0) { // livres
    let at = z - room / 2 + 0.03;
    while (at < z + room / 2 - 0.07) {
      const t = 0.022 + r() * 0.024, h = Math.min(0.29, 0.19 + r() * 0.1), w = 0.15 + r() * 0.04, col = POP[Math.floor(r() * POP.length)];
      slab('paint', [x - w / 2 - 0.02, x + w / 2 - 0.02, y, y + h, at, at + t], { color: r() < 0.25 ? C.white : col, bevel: 0.003 });
      slab('paint', [x - w / 2 - 0.0215, x - w / 2 - 0.018, y + h * 0.72, y + h * 0.78, at + 0.004, at + t - 0.004], { color: C.white });
      at += t + 0.0015;
    }
  } else if (k === 1) { // vase
    const p: [number, number][] = [[0.001, 0], [0.05, 0], [0.085, 0.05], [0.09, 0.09], [0.06, 0.16], [0.026, 0.2], [0.026, 0.235], [0.036, 0.25]];
    put('gloss', smooth(new THREE.LatheGeometry(new THREE.SplineCurve(p.map(([a, b]) => new THREE.Vector2(a, b))).getPoints(22), 28)), x, y, z, { color: c });
  } else if (k === 2) { // sphères empilées
    put('gloss', ball(0.075), x, y + 0.075, z - 0.05, { color: c }); put('gloss', ball(0.05), x - 0.02, y + 0.05, z + 0.085, { color: d }); put('gloss', ball(0.035), x - 0.06, y + 0.035, z + 0.02, { color: C.gold });
  } else if (k === 3) { // petits sapins modernes
    for (const [dz, h, col] of [[-0.09, 0.27, C.green], [0.03, 0.2, C.mint], [0.12, 0.14, C.white]] as const) { put('paint', cyl(0.001, 0.062, h, 28).rotateX(PI), x, y + 0.02 + h / 2, z + dz, { color: col }); put('paint', cyl(0.018, 0.018, 0.022, 12), x, y + 0.011, z + dz, { color: C.gold }); }
  } else if (k === 4) { // robot
    slab('gloss', [x - 0.05, x + 0.05, y + 0.03, y + 0.14, z - 0.06, z + 0.06], { color: c, bevel: 0.018 });
    slab('gloss', [x - 0.05, x + 0.045, y + 0.15, y + 0.25, z - 0.07, z + 0.07], { color: C.white, bevel: 0.03 });
    slab('paint', [x - 0.054, x - 0.048, y + 0.175, y + 0.225, z - 0.05, z + 0.05], { color: C.ink, bevel: 0.002 });
    for (const s of [-1, 1]) { put('glow', ball(0.011, 10, 8), x - 0.055, y + 0.2, z + s * 0.024, { color: C.sky }); put('gloss', cyl(0.016, 0.016, 0.035, 12), x, y + 0.017, z + s * 0.03, { color: C.ink }); put('gloss', ball(0.02, 12, 8), x, y + 0.095, z + s * 0.078, { color: d }); }
    put('gloss', cyl(0.004, 0.004, 0.04, 8), x, y + 0.265, z, { color: C.ink }); put('glow', ball(0.013, 12, 8), x, y + 0.29, z, { color: C.pink });
  } else if (k === 5) { // étoile debout
    put('gloss', smooth(new THREE.ExtrudeGeometry(star(0.115, 0.055), { depth: 0.028, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.012, bevelSegments: 2 }), 0.5), x + 0.015, y + 0.115, z, { color: C.gold, m: turn(PI / 2) });
  } else if (k === 6) { // réveil rond
    put('gloss', cyl(0.095, 0.095, 0.05, 32).rotateZ(PI / 2), x, y + 0.11, z, { color: c }); put('paint', cyl(0.078, 0.078, 0.004, 32).rotateZ(PI / 2), x - 0.027, y + 0.11, z, { color: C.white });
    slab('paint', [x - 0.033, x - 0.03, y + 0.108, y + 0.165, z - 0.005, z + 0.005], { color: C.ink }); slab('paint', [x - 0.033, x - 0.03, y + 0.105, y + 0.115, z - 0.002, z + 0.04], { color: C.ink });
    for (const s of [-1, 1]) put('gloss', cyl(0.007, 0.01, 0.04, 8), x, y + 0.018, z + s * 0.045, { color: C.ink });
  } else { // cadre
    slab('paint', [x + 0.02, x + 0.035, y, y + 0.27, z - 0.1, z + 0.1], { color: C.white, bevel: 0.003 });
    slab('paint', [x + 0.016, x + 0.021, y + 0.02, y + 0.25, z - 0.082, z + 0.082], { color: c });
    put('paint', cyl(0.045, 0.045, 0.004, 24).rotateZ(PI / 2), x + 0.014, y + 0.15, z, { color: d });
  }
}

export function furnish() {
  const { x0, x1, z0, z1, h } = SALON;
  /* tapis ronds */
  {
    const ring = (cx: number, cz: number, a: number, b: number, y: number, from: number, len: number, color: number) => {
      const g = new THREE.RingGeometry(Math.max(a, 0.0001), b, Math.max(10, Math.round((len / PI) * 40)), Math.max(1, Math.round((b - a) / 0.2)), from, len).rotateX(-PI / 2);
      put('soft', g, cx, y, cz, { color });
    };
    const [R, S] = RUGS;
    put('soft', puck(R.r, 0.026, 0.012, 88), R.x, 0, R.z, { color: C.cream });
    const bands: [number, number, number, number, number][] = [[0, 0.24, 0, C.gold, C.gold], [0.24, 0.52, 0.4, C.pink, C.red], [0.62, 0.92, 2.1, C.blue, C.sky], [1.02, 1.3, -0.7, C.gold, C.green], [1.4, 1.66, 1.2, C.pink, C.lilac], [1.72, 1.84, 0, C.blue, C.blue]];
    for (const [a, b, at, c, d] of bands) { ring(R.x, R.z, a, b, 0.0275, at, PI, c); ring(R.x, R.z, a, b, 0.0275, at + PI, PI, d); }
    put('soft', puck(S.r, 0.024, 0.011, 64), S.x, 0, S.z, { color: C.sky });
    ring(S.x, S.z, 0.78, 0.92, 0.0255, 0, PI * 2, C.white);
  }
  /* canapé : socle, assises, dossiers, accoudoirs ; il regarde la cheminée (-X) */
  {
    const [a, b, c, d] = [SOFA.x - SOFA.w / 2, SOFA.x + SOFA.w / 2, SOFA.z - SOFA.d / 2, SOFA.z + SOFA.d / 2], s = SOFA.seat, o = { color: C.cream, seg: 0.22 };
    for (const px of [a + 0.12, b - 0.1]) for (const pz of [c + 0.12, d - 0.12]) put('paint', cyl(0.018, 0.022, 0.13, 12), px, 0.065, pz, { color: C.ink });
    slab('soft', [a + 0.03, b - 0.02, 0.12, 0.33, c + 0.03, d - 0.03], { ...o, bevel: 0.05 });
    const m = (c + d) / 2;
    for (const [p, q] of [[c + 0.2, m], [m, d - 0.2]]) {
      slab('soft', [a, b - 0.27, 0.3, s, p + 0.004, q - 0.004], { ...o, bevel: 0.075 });
      slab('soft', [b - 0.44, b - 0.2, s - 0.03, SOFA.h, p + 0.006, q - 0.006], { ...o, bevel: 0.095 });
    }
    slab('soft', [b - 0.24, b, 0.14, SOFA.h - 0.1, c + 0.02, d - 0.02], { ...o, bevel: 0.08 });
    for (const [p, q] of [[c, c + 0.21], [d - 0.21, d]]) slab('soft', [a + 0.01, b - 0.01, 0.13, 0.63, p, q], { ...o, bevel: 0.085 });
    const face = -PI / 2;
    pillow(C.blue, -1.83, s + 0.2, 0.3, 0.2, new THREE.Euler(-0.3, face + 0.22, 0.06, 'YXZ'));
    pillow(C.pink, -1.94, s + 0.16, 0.6, 0.165, new THREE.Euler(-0.36, face - 0.12, -0.14, 'YXZ'));
    pillow(C.gold, -1.83, s + 0.2, 2.1, 0.2, new THREE.Euler(-0.3, face - 0.24, 0.08, 'YXZ'));
    pillow(C.green, -1.95, s + 0.15, 1.83, 0.155, new THREE.Euler(-0.36, face + 0.1, 0.16, 'YXZ'));
    // plaid rose replié sur l'accoudoir
    slab('soft', [a + 0.2, a + 0.52, 0.6, 0.645, d - 0.235, d + 0.015], { color: C.blush, bevel: 0.02, seg: 0.1 });
    slab('soft', [a + 0.2, a + 0.52, 0.3, 0.63, d - 0.005, d + 0.022], { color: C.blush, bevel: 0.012, seg: 0.1 });
  }
  /* table basse blanche */
  {
    const { x, z, w, d, h: H } = TABLE, top = H;
    put('gloss', plate(w, d, 0.045, 0.3), x, top - 0.045, z, { color: C.white });
    put('paint', puck(0.2, top - 0.05, 0.02, 40), x, 0.026, z - 0.26, { color: C.white });
    put('paint', puck(0.13, top - 0.05, 0.02, 32), x, 0.026, z + 0.34, { color: C.gold });
    [[-3.44, 0.92, 0.2, C.blue], [-3.36, 0.95, -0.35, C.pink], [-3.47, 0.88, 0.75, C.gold], [-3.29, 1.5, -0.12, C.white], [-3.45, 1.46, 0.3, C.red]].forEach(([px, pz, r, color], i) => put('paint', new THREE.BoxGeometry(0.115, 0.003, 0.16), px, top + 0.003 + i * 0.0032, pz, { m: turn(r), color }));
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(PI / 2, 0.5, 0, 'YXZ'));
    put('gloss', cyl(0.007, 0.007, 0.13, 12), -3.24, top + 0.028, 1.5, { m, color: C.blue });
    // tasse, et coupe de mandarines
    put('gloss', puck(0.043, 0.085, 0.008, 28, 0.036), -3.56, top, 1.2, { color: C.red });
    put('gloss', new THREE.TorusGeometry(0.026, 0.007, 8, 18), -3.56, top + 0.045, 1.25, { color: C.red, m: turn(PI / 2) });
    put('gloss', smooth(new THREE.LatheGeometry([[0.001, 0.008], [0.05, 0.008], [0.1, 0.035], [0.118, 0.066], [0.112, 0.066], [0.09, 0.034], [0.04, 0.02]].map(([a, b]) => new THREE.Vector2(a, b)), 32)), -3.3, top, 1.2, { color: C.sky });
    for (const [px, pz, py] of [[-0.045, -0.02, 0.05], [0.04, -0.035, 0.05], [0.01, 0.048, 0.05], [0, 0, 0.098]]) { put('soft', ball(0.037, 16, 10).scale(1, 0.88, 1), -3.3 + px, top + py, 1.2 + pz, { color: C.orange }); put('paint', cyl(0.004, 0.006, 0.006, 6), -3.3 + px, top + py + 0.034, 1.2 + pz, { color: C.green }); }
  }
  /* lampadaire à globe */
  {
    const { x, z } = byId('lamp');
    put('paint', puck(0.16, 0.03, 0.01, 36), x, 0, z, { color: C.ink });
    put('paint', cyl(0.011, 0.011, 1.42, 12, false, 5), x, 0.73, z, { color: C.ink });
    put('paint', cyl(0.045, 0.045, 0.03, 20), x, 1.45, z, { color: C.gold });
    put('glow', ball(0.15, 32, 20), x, 1.6, z, { color: 0xffeed2, noShadow: true });
  }
  /* pouf */
  {
    const { x, z } = byId('pouf');
    put('soft', puck(0.26, 0.4, 0.08, 40, 0.24), x, 0, z, { color: C.gold });
    put('paint', cyl(0.024, 0.02, 0.014, 16), x, 0.402, z, { color: C.white });
  }
  /* coin lecture : fauteuil enveloppant tourné vers le sapin, guéridon, lampe champignon */
  {
    const { x, z } = byId('armchair'), face = Math.atan2(-1, 0.45), s = new THREE.Shape(), A = 0.62;
    s.absarc(0, 0, 0.44, PI / 2 + A, PI * 2.5 - A, false); s.absarc(0, 0, 0.33, PI * 2.5 - A, PI / 2 + A, true); s.closePath();
    const shell = smooth(new THREE.ExtrudeGeometry(s, { depth: 0.56, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.035, bevelSegments: 4, curveSegments: 26 }).rotateX(PI / 2).translate(0, 0.8, 0), 0.8);
    const p = shell.attributes.position; // dossier plus haut que les accoudoirs
    for (let i = 0; i < p.count; i++) { const back = Math.min(1, Math.max(0, 0.5 - p.getZ(i) * 1.5)); if (p.getY(i) > 0.5) p.setY(i, p.getY(i) - 0.2 + back * 0.34); }
    shell.computeVertexNormals();
    put('soft', smooth(shell, 0.8), x, 0, z, { color: C.pink, m: turn(face) });
    put('soft', puck(0.33, 0.2, 0.05, 36), x, 0.25, z, { color: C.blush });
    put('paint', puck(0.25, 0.05, 0.015, 32), x, 0.024, z, { color: C.white }); put('paint', cyl(0.05, 0.05, 0.2, 16), x, 0.15, z, { color: C.white });
    pillow(C.blue, x + Math.sin(face) * -0.17, 0.62, z + Math.cos(face) * -0.17, 0.155, new THREE.Euler(-0.25, face, 0.1, 'YXZ'));
    const t = byId('side');
    put('gloss', puck(0.21, 0.028, 0.01, 36), t.x, 0.472, t.z, { color: C.white }); put('paint', cyl(0.014, 0.014, 0.45, 12), t.x, 0.25, t.z, { color: C.gold }); put('paint', puck(0.13, 0.02, 0.008, 28), t.x, 0, t.z, { color: C.gold });
    put('gloss', cyl(0.03, 0.055, 0.2, 24).rotateX(PI), t.x, 0.6, t.z, { color: C.blue });
    put('gloss', new THREE.SphereGeometry(0.135, 32, 12, 0, PI * 2, 0, PI / 2).scale(1, 0.85, 1), t.x, 0.7, t.z, { color: C.blue, noShadow: true });
    put('glow', cyl(0.128, 0.128, 0.006, 32), t.x, 0.7, t.z, { color: 0xffd7e6, noShadow: true });
  }
  /* étagère blanche garnie, contre le mur est */
  {
    const f = byId('shelf'), [a, b, c, d, H] = [f.x - f.w / 2 + 0.04, f.x + f.w / 2, f.z - f.d / 2, f.z + f.d / 2, f.h], t = 0.035, r = rng(41);
    slab('paint', [b - 0.02, b, 0.04, H, c, d], { color: 0xf0f1f7, seg: 0.4 });
    const rows = [0.06, 0.53, 1.0, 1.47, 1.94, H - t];
    for (const y of rows) slab('paint', [a, b, y, y + t, c, d], { color: C.white, seg: 0.3, bevel: 0.006 });
    const cuts = [[0.33, 0.7], [0.45], [0.28, 0.66], [0.55], [0.36, 0.72]];
    const kinds = [[7, 0, 2], [0, 5], [4, 0, 1], [0, 3], [1, 0, 6]];
    for (const z of [c, d - t]) slab('paint', [a, b, 0, H, z, z + t], { color: C.white, seg: 0.3, bevel: 0.006 });
    cuts.forEach((row, j) => {
      const at = [0, ...row, 1].map((k) => c + t / 2 + (d - c - t) * k);
      row.forEach((_, i) => slab('paint', [a + 0.01, b - 0.02, rows[j] + t, rows[j + 1], at[i + 1] - t / 2, at[i + 1] + t / 2], { color: C.white, seg: 0.3 }));
      for (let i = 0; i < at.length - 1; i++) {
        const room = at[i + 1] - at[i] - t;
        if ((j * 2 + i) % 5 === 1) slab('paint', [b - 0.03, b - 0.019, rows[j] + t, rows[j + 1], at[i] + t / 2, at[i + 1] - t / 2], { color: [C.blush, C.sky, C.gold, C.mint][(j + i) % 4], seg: 0.3 });
        trinket(kinds[j][i], (a + b) / 2 - 0.02, rows[j] + t, (at[i] + at[i + 1]) / 2, room, r);
      }
    });
  }
  plant(byId('plant-ne').x, byId('plant-ne').z, C.gold, 3, 1.12);
  plant(byId('plant-sw').x, byId('plant-sw').z, C.blue, 8, 1.12);

  /* affiches encadrées, mur sud */
  {
    const frame = (x: number, y: number, w: number, hh: number, bg: number) => {
      slab('paint', [x - w / 2 - 0.022, x + w / 2 + 0.022, y - hh / 2 - 0.022, y + hh / 2 + 0.022, z1 - 0.03, z1], { color: C.ink, bevel: 0.004 });
      slab('paint', [x - w / 2, x + w / 2, y - hh / 2, y + hh / 2, z1 - 0.034, z1 - 0.028], { color: bg });
      return (s: THREE.Shape, dx: number, dy: number, c: number, layer: number) => flatOn('paint', s, x + dx, y + dy, z1 - 0.036 - layer * 0.0025, c);
    };
    const disc = (r: number, a = 0, b = PI * 2) => { const s = new THREE.Shape(); s.absarc(0, 0, r, a, b, false); s.closePath(); return s; };
    const poly = (...p: [number, number][]) => new THREE.Shape(p.map(([a, b]) => new THREE.Vector2(a, b)));
    // montagnes et soleil (le tracé est vu en miroir : +x va vers la gauche)
    const a = frame(-4.15, 2.35, 0.95, 1.3, C.sky);
    a(disc(0.2), 0.14, 0.25, C.gold, 0); a(poly([-0.475, -0.65], [0.475, -0.65], [0.475, -0.02], [0.2, 0.2], [-0.1, -0.12], [-0.475, 0.08]), 0, 0, C.blue, 1); a(poly([-0.475, -0.65], [0.475, -0.65], [0.475, -0.36], [0.05, -0.16], [-0.475, -0.42]), 0, 0, C.white, 2); a(poly([0.05, 0.075], [0.2, 0.2], [0.33, 0.1], [0.24, 0.06], [0.17, 0.11], [0.11, 0.045]), 0, 0, C.white, 2);
    const b = frame(-2.95, 2.35, 0.95, 1.3, C.cream);
    b(disc(0.32, PI, PI * 2), 0, 0.42, C.pink, 0); b(disc(0.32, 0, PI), 0, -0.05, C.blue, 0); b(disc(0.32, PI, PI * 2), 0, -0.1, C.gold, 1); b(disc(0.13), 0, -0.5, C.red, 0);
    const c = frame(3.35, 2.15, 1.5, 1.0, C.pink);
    c(disc(0.3), 0.28, 0.06, C.white, 0); c(disc(0.24), 0.17, 0.1, C.pink, 1); // lune
    for (const [dx, dy, s] of [[-0.45, 0.24, 0.07], [-0.12, 0.32, 0.045], [-0.3, 0, 0.04]]) c(star(s, s * 0.42), dx, dy, C.gold, 1);
    c(poly([-0.75, -0.5], [0.75, -0.5], [0.75, -0.24], [0.3, -0.34], [-0.2, -0.2], [-0.75, -0.32]), 0, 0, C.blue, 2);
  }
  /* porte d'entrée bleue, cadre blanc, poignée fine, paillasson */
  {
    const [a, b, z] = [DOOR.x - DOOR.w / 2, DOOR.x + DOOR.w / 2, z1 + 0.03];
    slab('paint', [a, b, 0, DOOR.h, z, z + 0.07], { color: C.blue, seg: 0.3 });
    for (const s of [-1, 1]) slab('paint', [s < 0 ? a - 0.07 : b, s < 0 ? a : b + 0.07, 0, DOOR.h + 0.07, z1 - 0.022, z1 + 0.03], { color: C.white, bevel: 0.006, seg: 0.4 });
    slab('paint', [a, b, DOOR.h, DOOR.h + 0.07, z1 - 0.022, z1 + 0.03], { color: C.white, bevel: 0.006, seg: 0.4 });
    slab('gloss', [0.42, 0.445, 0.86, 1.3, z - 0.055, z - 0.03], { color: C.gold, bevel: 0.01 });
    for (const y of [0.92, 1.24]) slab('gloss', [0.424, 0.441, y - 0.01, y + 0.01, z - 0.035, z], { color: C.gold });
    put('soft', plate(0.95, 0.6, 0.02, 0.12, 0.006), 0, 0, 4.42, { color: C.pink });
  }
  /* baie vitrée : cadres noirs très fins, porte coulissante, guirlande de globes */
  {
    const zc = z0 - 0.1, t = 0.02, o = { color: C.ink, seg: 0.6 };
    const post = (x: number, w: number, a = 0, b: number = BAY.h, z = zc) => slab('paint', [x - w / 2, x + w / 2, a, b, z - t, z + t], o);
    const rail = (xa: number, xb: number, y: number, w: number, z = zc) => slab('paint', [xa, xb, y - w / 2, y + w / 2, z - t, z + t], o);
    post(BAY.x0 + 0.02, 0.04); post(BAY.x1 - 0.02, 0.04); post(BAY.doorX0, 0.035);
    for (const x of [-1.8, 0.4]) post(x, 0.028);
    rail(BAY.x0, BAY.x1, 0.02, 0.04); rail(BAY.x0, BAY.x1, BAY.h - 0.02, 0.04);
    const y = (x: number) => 4.56 - 0.17 * Math.abs(Math.sin(((x + 4.2) / 2.1) * PI)) ** 1.2, P: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i++) { const x = -4.2 + (8.4 * i) / 64; P.push(V(x, y(x), z0 + 0.05)); }
    put('paint', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 128, 0.006, 5), 0, 0, 0, { color: C.ink, noShadow: true });
    const cols = [0xff86ba, 0xffd36b, 0x7fa0ff, 0x8fe8bd, 0xff8a7a];
    for (let i = 0; i < 24; i++) { const x = -4.2 + (8.4 * (i + 0.5)) / 24; put('glow', ball(0.042, 14, 10), x, y(x) - 0.052, z0 + 0.05, { color: cols[i % 5], noShadow: true }); put('paint', cyl(0.014, 0.014, 0.022, 10), x, y(x) - 0.01, z0 + 0.05, { color: C.ink, noShadow: true }); }
  }
  /* piano droit blanc : les touches, mobiles, sont ajoutées par le site */
  {
    const { x, z, w, d, h: H, keyY, keyZ, keys } = PIANO, back = z + d / 2, L = x - w / 2, R = x + w / 2, face = back - 0.32;
    slab('gloss', [L, R, 0.1, H - 0.03, face, back], { color: C.white, bevel: 0.012, seg: 0.25 });
    slab('gloss', [L - 0.012, R + 0.012, H - 0.03, H, face - 0.03, back], { color: C.blue, bevel: 0.012, seg: 0.3 });
    slab('gloss', [L, R, 0, 0.1, face + 0.02, back], { color: C.blue, bevel: 0.006, seg: 0.3 });
    // plateau du clavier, joues, règle devant les touches
    slab('gloss', [L, R, keyY - 0.12, keyY - 0.045, keyZ - 0.035, face + 0.01], { color: C.white, bevel: 0.01, seg: 0.25 });
    slab('gloss', [x - keys / 2, x + keys / 2, keyY - 0.05, keyY - 0.03, keyZ - 0.03, face], { color: C.ink, seg: 0.3 });
    for (const [a, b] of [[L, x - keys / 2 - 0.004], [x + keys / 2 + 0.004, R]]) slab('gloss', [a, b, keyY - 0.06, keyY + 0.05, keyZ - 0.035, face + 0.01], { color: C.white, bevel: 0.012, seg: 0.25 });
    slab('gloss', [x - keys / 2, x + keys / 2, keyY - 0.01, keyY + 0.035, face - 0.012, face + 0.01], { color: C.pink, seg: 0.3 });
    // pupitre et partition, liseré doré
    slab('paint', [x - 0.42, x + 0.42, keyY + 0.075, keyY + 0.09, face - 0.05, face], { color: C.gold, bevel: 0.004, seg: 0.3 });
    const lean = (sx: number, c: number, g: THREE.BufferGeometry, up: number) => put('paint', g, x + sx, keyY + 0.215 + up, face - 0.035, { color: c, m: new THREE.Matrix4().makeRotationX(0.13) });
    for (const s of [-1, 1]) {
      lean(s * 0.105, 0xffffff, new THREE.BoxGeometry(0.2, 0.25, 0.004), 0);
      for (let i = 0; i < 4; i++) lean(s * 0.105, [C.blue, C.pink, C.gold, C.green][i], new THREE.BoxGeometry(0.15, 0.007, 0.006), 0.075 - i * 0.05);
    }
    // pieds en console, et trois pédales dorées
    for (const s of [L + 0.05, R - 0.05]) { put('gloss', cyl(0.022, 0.03, keyY - 0.12, 16), s, (keyY - 0.12) / 2, keyZ + 0.03, { color: C.blue }); }
    for (const p of [-0.09, 0, 0.09]) slab('gloss', [x + p - 0.018, x + p + 0.018, 0.035, 0.05, face - 0.11, face + 0.03], { color: C.gold, bevel: 0.005 });
    // vase et petite étoile posés dessus
    put('gloss', puck(0.05, 0.13, 0.012, 24, 0.035), x + 0.55, H, back - 0.17, { color: C.pink });
    put('paint', ball(0.06, 16, 12), x + 0.55, H + 0.19, back - 0.17, { color: C.green }); for (let i = 0; i < 7; i++) put('paint', ball(0.014, 8, 6), x + 0.55 + Math.cos(i * 2.4) * 0.055, H + 0.19 + Math.sin(i * 1.7) * 0.045, back - 0.2 + Math.sin(i * 2.4) * 0.02, { color: [C.red, C.gold][i % 2] });
    // banc
    const q = byId('bench');
    put('soft', plate(q.w, q.d, 0.09, 0.05, 0.022), q.x, 0.41, q.z, { color: C.blue });
    slab('gloss', [q.x - q.w / 2 + 0.03, q.x + q.w / 2 - 0.03, 0.36, 0.41, q.z - q.d / 2 + 0.03, q.z + q.d / 2 - 0.03], { color: C.white, bevel: 0.008, seg: 0.3 });
    for (const a of [-1, 1]) for (const b of [-1, 1]) put('gloss', cyl(0.013, 0.02, 0.36, 12), q.x + a * (q.w / 2 - 0.07), 0.18, q.z + b * (q.d / 2 - 0.07), { color: C.white });
  }
  /* cinq enceintes blanches, tournées vers le milieu de la pièce */
  for (const s of SPEAKERS) {
    const mid = s.x < 6 ? [0, 0] : [8.2, 2], a = Math.atan2(mid[0] - s.x, mid[1] - s.z), m = (dx: number, dy: number, dz: number, rx = 0) => new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeTranslation(dx, dy, dz)).multiply(new THREE.Matrix4().makeRotationX(rx));
    put('gloss', new RoundedBoxGeometry(0.2, 0.34, 0.19, 3, 0.03), s.x, s.y, s.z, { color: C.white, m: m(0, 0, 0) });
    for (const [r, y, c] of [[0.066, -0.06, C.blue], [0.032, 0.085, C.pink]]) {
      put('paint', cyl(r, r, 0.012, 28), s.x, s.y, s.z, { color: C.ink, m: m(0, y, 0.094, PI / 2) });
      put('paint', new THREE.TorusGeometry(r, 0.006, 8, 30), s.x, s.y, s.z, { color: c, m: m(0, y, 0.1) });
      put('gloss', ball(r * 0.42, 14, 10), s.x, s.y, s.z, { color: c, m: m(0, y, 0.096) });
    }
    put('paint', cyl(0.012, 0.012, 0.2, 10), s.x, s.y, s.z, { color: C.grey, m: m(0, 0, -0.15, PI / 2) });
  }
  /* anneaux lumineux suspendus, et bandeau du plafond */
  {
    for (const [r, y, dx, dz] of [[0.95, 4.72, 0, 0], [0.62, 4.42, 0.12, -0.08], [0.34, 4.14, -0.08, 0.06]]) {
      put('paint', new THREE.TorusGeometry(r, 0.024, 10, 72).rotateX(PI / 2), dx, y + 0.014, dz, { color: C.white, noShadow: true });
      put('glow', new THREE.TorusGeometry(r, 0.02, 10, 72).rotateX(PI / 2), dx, y - 0.012, dz, { color: 0xfff4e4, noShadow: true });
      for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2 + r; put('paint', cyl(0.0025, 0.0025, h - y, 5), dx + Math.cos(a) * r, (h + y) / 2, dz + Math.sin(a) * r, { color: C.grey, noShadow: true }); }
    }
    const [e, y] = [0.05, h - 0.09];
    for (const [a, b, c, d] of [[x0, x1, z0, z0 + e], [x0, x1, z1 - e, z1], [x1 - e, x1, z0, z1], [x0, x0 + e, z0, z1]]) {
      slab('paint', [a, b, y - 0.03, y, c, d], { color: C.white, noShadow: true });
      slab('glow', [a, b, y, y + 0.012, c, d], { color: 0xfff1e0, noShadow: true });
    }
  }
  /* pied du sapin, cadeaux, voie du train */
  {
    const { x, z } = TREE, r = rng(11), placed: [number, number, number][] = [];
    put('gloss', puck(0.36, 0.42, 0.05, 40, 0.3), x, 0, z, { color: C.white });
    put('paint', cyl(0.075, 0.02, 3.5, 12, false, 6), x, 2.15, z, { color: 0x7a5a45 });
    const wrap: [number, number][] = [[C.blue, C.gold], [C.pink, C.white], [C.white, C.red], [C.gold, C.blue], [C.red, C.white], [C.green, C.gold], [C.sky, C.pink], [C.white, C.blue], [C.lilac, C.white], [C.pink, C.gold], [C.red, C.gold], [C.mint, C.white]];
    let k = 0;
    for (let n = 0; n < 6000 && k < wrap.length; n++) {
      const s = 0.12 + r() * 0.075, a = r() * PI * 2, d = 0.42 + s * 1.2 + r() * (0.74 - s * 1.6), [px, pz] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
      if (d + s * 1.3 > 1.26 || placed.some((q) => Math.hypot(q[0] - px, q[1] - pz) < q[2] + s * 1.3)) continue;
      placed.push([px, pz, s * 1.3]);
      const [color, rib] = wrap[k], H = s * (1.1 + r() * 1.0), ry = r() * 3, m = turn(ry);
      if (k % 4 === 2) { // boîte ronde
        put('paint', puck(s * 0.95, H, 0.012, 36), px, 0, pz, { color }); put('paint', puck(s, H * 0.28, 0.01, 36), px, H * 0.78, pz, { color: rib });
      } else {
        put('paint', new THREE.BoxGeometry(s * 2, H, s * 1.8, 2, 2, 2), px, H / 2, pz, { m, color });
        put('gloss', new THREE.BoxGeometry(s * 2.03, H * 1.012, 0.036), px, H / 2 + 0.001, pz, { m, color: rib }); put('gloss', new THREE.BoxGeometry(0.036, H * 1.012, s * 1.83), px, H / 2 + 0.001, pz, { m, color: rib });
      }
      const top = k % 4 === 2 ? H * 1.06 : H;
      for (const sg of [-1, 1]) put('gloss', new THREE.TorusGeometry(0.042, 0.013, 8, 18).scale(1, 0.75, 1.5), px, top + 0.028, pz, { m: m.clone().multiply(new THREE.Matrix4().makeTranslation(sg * 0.042, 0, 0)).multiply(new THREE.Matrix4().makeRotationZ(sg * 0.35)), color: rib });
      put('gloss', ball(0.02, 12, 8), px, top + 0.018, pz, { color: rib });
      k++;
    }
    console.log(`${k} cadeaux posés`);
    for (const rr of [TRAIN.r - 0.045, TRAIN.r + 0.045]) put('paint', new THREE.TorusGeometry(rr, 0.007, 6, 120).rotateX(PI / 2), x, 0.031, z, { color: C.blue });
    for (let i = 0; i < 72; i++) put('paint', new THREE.BoxGeometry(0.15, 0.014, 0.034), x + Math.cos((i / 72) * PI * 2) * TRAIN.r, 0.016, z + Math.sin((i / 72) * PI * 2) * TRAIN.r, { m: turn((-i / 72) * PI * 2), color: C.white });
  }
  /* poste du train */
  {
    const { x, z, h: H } = STATION;
    put('paint', puck(0.12, 0.03, 0.01, 28), x, 0, z, { color: C.white });
    put('paint', cyl(0.024, 0.024, H - 0.08, 16, false, 4), x, H / 2, z, { color: C.white });
    put('gloss', puck(0.1, 0.07, 0.02, 32), x, H - 0.07, z, { color: C.blue });
  }
  kitchen();
}

/** Cuisine blanche, volumes fixes. Portes, tiroirs, distributeur et provisions sont dans src/kitchen/ : ils bougent. */
function kitchen() {
  const K = KITCHEN, cx = 9.4, edge = { color: C.white, seg: 0.4 };
  /** façade lisse, avec un creux de prise de main en haut */
  const front = (za: number, zb: number, x: number, dir: number, y0: number, y1: number, color: number = C.white) => slab('paint', [Math.min(x, x + dir * 0.02), Math.max(x, x + dir * 0.02), y0 + 0.004, y1 - 0.004, za + 0.003, zb - 0.003], { color, bevel: 0.004, seg: 0.4 });
  // caissons : pleins au milieu, creux derrière la porte des croquettes (à gauche) et les tiroirs (à droite)
  const L = STORES.pantry, T = STORES.drawers;
  slab('paint', [cx + 0.04, K.x1, 0.09, 0.86, L.z1, T.z0], { color: 0xdfe1ea, seg: 0.4 });
  for (const [a, b] of [[L.z0, L.z1], [T.z0, T.z1]]) {
    slab('paint', [K.x1 - 0.03, K.x1, 0.09, 0.86, a, b], edge);
    slab('paint', [cx + 0.04, K.x1, 0.09, 0.11, a, b], edge); slab('paint', [cx + 0.04, K.x1, 0.84, 0.88, a, b], edge);
  }
  slab('paint', [cx + 0.04, K.x1, 0.09, 0.86, L.z1 - 0.015, L.z1], edge); slab('paint', [cx + 0.04, K.x1, 0.09, 0.86, T.z0, T.z0 + 0.015], edge); slab('paint', [cx + 0.04, K.x1, 0.09, 0.86, T.z1 - 0.015, T.z1], edge);
  slab('paint', [cx + 0.09, K.x1, 0, 0.09, -1, 4.29], { color: C.grey, seg: 0.6 });
  slab('gloss', [cx - 0.01, K.x1, 0.88, 0.92, -1, 4.29], { color: 0xf7f7fb, bevel: 0.006, seg: 0.25 });
  for (let i = 1; i < 8; i++) { const [a, b] = [-1 + (5.29 * i) / 9, -1 + (5.29 * (i + 1)) / 9]; if (i === 1 || i === 4) { front(a, b, cx + 0.04, -1, 0.09, 0.34); front(a, b, cx + 0.04, -1, 0.35, 0.6); front(a, b, cx + 0.04, -1, 0.61, 0.85); } else front(a, b, cx + 0.04, -1, 0.09, 0.85); }
  slab('gloss', [K.x1 - 0.012, K.x1, 0.92, 1.5, -1, 4.29], { color: 0xe4ecff, seg: 0.4 });
  // placards hauts, avec une niche ouverte et colorée
  for (const [a, b] of [[-1, 1.05], [2.25, 4.29]]) {
    const open = a < 0 ? STORES.sweets : STORES.cups, [s0, s1] = a < 0 ? [a, open.z0] : [open.z1, b];
    slab('paint', [9.67, K.x1, 1.5, 2.3, s0, s1], edge);
    for (let i = 0; i < 2; i++) front(s0 + ((s1 - s0) * i) / 2, s0 + ((s1 - s0) * (i + 1)) / 2, 9.67, -1, 1.5, 2.3);
    // placard qui s'ouvre : fond, côtés, dessus, dessous, étagère
    slab('paint', [K.x1 - 0.02, K.x1, 1.5, 2.3, open.z0, open.z1], { color: a < 0 ? C.blush : 0xd6e3ff, seg: 0.3 });
    for (const z of [open.z0, open.z1 - 0.02]) slab('paint', [9.67, K.x1, 1.5, 2.3, z, z + 0.02], edge);
    for (const y of [1.5, open.shelf - 0.02, 2.28]) slab('paint', [9.67, K.x1, y, y + 0.02, open.z0, open.z1], edge);
    slab('glow', [9.72, 9.75, 1.492, 1.5, a + 0.05, b - 0.05], { color: 0xfff4e6, noShadow: true });
  }
  slab('paint', [K.x1 - 0.02, K.x1, 1.5, 2.3, 1.05, 2.25], { color: C.blush, seg: 0.4 });
  for (const y of [1.5, 1.89, 2.275]) slab('paint', [9.67, K.x1, y, y + 0.025, 1.05, 2.25], edge);
  const pop = [C.blue, C.gold, C.red, C.green, C.sky];
  for (let i = 0; i < 5; i++) { put('gloss', puck(0.045, 0.09, 0.008, 24, 0.038), 9.83, 1.525, 1.2 + i * 0.22, { color: pop[i] }); put('gloss', new THREE.TorusGeometry(0.026, 0.007, 8, 16), 9.83, 1.572, 1.25 + i * 0.22, { color: pop[i], m: turn(PI / 2) }); }
  for (let i = 0; i < 4; i++) put('gloss', puck(0.055, 0.16 + (i % 2) * 0.05, 0.012, 24), 9.84, 1.915, 1.22 + i * 0.27, { color: [C.white, C.pink, C.white, C.gold][i] });
  // plaque de cuisson, évier, robinet
  slab('gloss', [9.47, 9.9, 0.92, 0.926, -0.3, 0.42], { color: C.ink, bevel: 0.002 });
  for (const [x, z, r] of [[9.58, -0.12, 0.075], [9.78, -0.12, 0.06], [9.58, 0.24, 0.06], [9.78, 0.24, 0.085]]) put('paint', new THREE.TorusGeometry(r, 0.0025, 4, 32).rotateX(PI / 2), x, 0.927, z, { color: C.grey });
  slab('gloss', [9.52, 9.86, 0.921, 0.9245, 2.45, 3.05], { color: C.grey, bevel: 0.001 }); slab('paint', [9.55, 9.83, 0.9235, 0.926, 2.48, 3.02], { color: 0x9aa0b4 });
  put('gloss', cyl(0.013, 0.013, 0.28, 14), 9.92, 1.06, 2.75, { color: C.ink }); put('gloss', new THREE.TorusGeometry(0.075, 0.011, 8, 18, PI), 9.845, 1.2, 2.75, { color: C.ink }); put('gloss', cyl(0.011, 0.011, 0.05, 10), 9.77, 1.175, 2.75, { color: C.ink });
  // réfrigérateur blanc, aimants colorés
  slab('gloss', [9.34, K.x1, 0.03, 1.19, 4.32, 4.98], { color: 0xf2f3f8, bevel: 0.02, seg: 0.25 });
  slab('gloss', [K.x1 - 0.04, K.x1, 1.19, 2.05, 4.32, 4.98], { color: 0xe8f3ff, seg: 0.25 }); slab('gloss', [9.34, K.x1, 2.01, 2.05, 4.32, 4.98], { color: 0xf2f3f8, seg: 0.25 });
  for (const z of [4.32, 4.95]) slab('gloss', [9.34, K.x1, 1.19, 2.05, z, z + 0.03], { color: 0xf2f3f8, seg: 0.25 });
  slab('gloss', [9.4, K.x1, STORES.fridge.shelf - 0.015, STORES.fridge.shelf, 4.35, 4.95], { color: 0xcfe6ff, seg: 0.25 }); slab('glow', [9.95, 9.958, 1.96, 1.985, 4.4, 4.9], { color: 0xf2f8ff, noShadow: true });
  slab('gloss', [9.31, 9.35, 0.05, 1.18, 4.33, 4.97], { color: C.white, bevel: 0.012, seg: 0.3 });
  for (const [y, z, c] of [[1.02, 4.55, C.pink], [0.92, 4.7, C.gold], [1.06, 4.78, C.blue], [0.85, 4.52, C.green]]) put('gloss', cyl(0.024, 0.024, 0.012, 20).rotateZ(PI / 2), 9.305, y, z, { color: c });
  // îlot : plateau blanc, côté bleu
  const f = byId('island'), [a, b, c, d] = [f.x - 0.4, f.x + 0.4, f.z - 0.92, f.z + 0.92];
  slab('paint', [a + 0.18, b, 0.07, 0.87, c + 0.02, d - 0.02], { color: C.blue, seg: 0.3 }); slab('paint', [a + 0.22, b - 0.04, 0, 0.07, c + 0.06, d - 0.06], { color: C.ink, seg: 0.6 });
  slab('gloss', [a - 0.02, b + 0.02, 0.87, 0.92, c - 0.02, d + 0.02], { color: C.white, bevel: 0.012, seg: 0.2 });
  for (let i = 0; i < 3; i++) front(c + 0.02 + (i * 1.8) / 3, c + 0.02 + ((i + 1) * 1.8) / 3, b, 1, 0.08, 0.86);
  for (const [id, col] of [['stool-1', C.pink], ['stool-2', C.gold]] as const) {
    const s = byId(id);
    put('paint', puck(0.2, 0.025, 0.01, 32), s.x, 0, s.z, { color: C.white }); put('paint', cyl(0.022, 0.022, 0.62, 14), s.x, 0.33, s.z, { color: C.white });
    put('paint', new THREE.TorusGeometry(0.13, 0.009, 8, 32).rotateX(PI / 2), s.x, 0.26, s.z, { color: C.white }); put('soft', puck(0.19, 0.09, 0.035, 36), s.x, 0.64, s.z, { color: col });
  }
  for (const [z, col] of [[1.1, C.pink], [2.1, C.gold]]) {
    put('paint', cyl(0.004, 0.004, K.h - 2.05, 6), 8.05, (K.h + 2.05) / 2, z, { color: C.ink, noShadow: true });
    put('gloss', new THREE.SphereGeometry(0.17, 36, 14, 0, PI * 2, 0, PI / 2), 8.05, 1.9, z, { color: col, noShadow: true }); put('glow', cyl(0.16, 0.16, 0.006, 32), 8.05, 1.9, z, { color: 0xfff1dc, noShadow: true });
  }
}
