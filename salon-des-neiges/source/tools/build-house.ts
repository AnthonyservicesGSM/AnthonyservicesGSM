/**
 * Construit media/house.glb (décor fixe, Meshopt) et media/light.webp
 * (lumière indirecte + occlusion ambiante précalculées).
 *   npm run assets:house            — complet
 *   npm run assets:house -- --fast  — aperçu rapide (peu de rayons)
 */
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { Worker } from 'node:worker_threads';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { meshopt, quantize } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BAY, byId, DOOR, FIREPLACE, KITCHEN, OPENING, SALON, SOFA, STATION, TABLE, TRAIN, TREE } from '../src/world/layout.ts';
import { BAKE_MAX } from '../src/world/lighting-data.ts';
import { MATERIALS } from '../src/world/materials-data.ts';
import { compose, cyl, model, parts, put, quads, rng, slab, V, wall } from './geo.ts';

const FAST = process.argv.includes('--fast');
const SRC = process.env.SALON_SOURCES ?? '/tmp/salon-sources';
const M = (cat: string, name: string) => `${SRC}/polyhaven-models-${cat}/${name}/1k/${name}_1k.gltf`;
const OUT = new URL('../../media/', import.meta.url).pathname;
const { x0, x1, z0, z1, h } = SALON;
const PI = Math.PI;

/* ------------------------------------------------------------------ murs */
const WAINS = 1.0;
// sols
wall('floor', V(x0, 0, z1), V(x1 - x0, 0, 0), V(0, 0, z0 - z1), 20);
wall('floor', V(x1, 0, OPENING.z1), V(0.25, 0, 0), V(0, 0, -3), 20);
wall('floor', V(KITCHEN.x0, 0, KITCHEN.z1), V(KITCHEN.x1 - KITCHEN.x0, 0, 0), V(0, 0, KITCHEN.z0 - KITCHEN.z1), 18);
// plafonds
wall('plaster', V(x0, h, z0), V(x1 - x0, 0, 0), V(0, 0, z1 - z0), 10);
wall('plaster', V(KITCHEN.x0, KITCHEN.h, KITCHEN.z0), V(KITCHEN.x1 - KITCHEN.x0, 0, 0), V(0, 0, KITCHEN.z1 - KITCHEN.z0), 10);
/** mur vertical : départ (x,z), direction u, plage de hauteur */
const vwall = (mat: string, x: number, z: number, ux: number, uz: number, ya: number, yb: number, d = 16) =>
  wall(mat, V(x, ya, z), V(ux, 0, uz), V(0, yb - ya, 0), d);
const two = (x: number, z: number, ux: number, uz: number, top = h) => {
  vwall('wood', x, z, ux, uz, 0, WAINS);
  vwall('plaster', x, z, ux, uz, WAINS, top);
};
// nord (normale +Z : u vers +X)
two(x0, z0, BAY.x0 - x0, 0);
two(BAY.x1, z0, x1 - BAY.x1, 0);
vwall('plaster', BAY.x0, z0, BAY.x1 - BAY.x0, 0, BAY.h, h);
// tableaux de la baie
vwall('plaster', BAY.x0, z0 - 0.25, 0, 0.25, 0, BAY.h);
vwall('plaster', BAY.x1, z0, 0, -0.25, 0, BAY.h);
wall('plaster', V(BAY.x0, BAY.h, z0 - 0.25), V(BAY.x1 - BAY.x0, 0, 0), V(0, 0, 0.25), 16);
wall('wood', V(BAY.x0, 0.004, z0), V(BAY.x1 - BAY.x0, 0, 0), V(0, 0, -0.25), 16);
// ouest (normale +X : u vers -Z)
const fz0 = FIREPLACE.z - FIREPLACE.w / 2, fz1 = FIREPLACE.z + FIREPLACE.w / 2;
two(x0, z1, 0, fz1 - z1);
two(x0, fz0, 0, z0 - fz0);
// sud (normale -Z : u vers -X)
const dx0 = DOOR.x - DOOR.w / 2, dx1 = DOOR.x + DOOR.w / 2;
two(x1, z1, dx1 - x1, 0);
two(dx0, z1, x0 - dx0, 0);
vwall('plaster', dx1, z1, -DOOR.w, 0, DOOR.h, h);
// est (normale -X : u vers +Z)
two(x1, z0, 0, OPENING.z0 - z0);
two(x1, OPENING.z1, 0, z1 - OPENING.z1);
vwall('plaster', x1, OPENING.z0, 0, 3, OPENING.h, h);
// épaisseur de l'ouverture
vwall('plaster', x1 + 0.25, OPENING.z0, -0.25, 0, 0, OPENING.h);
quads[quads.length - 1].o.set(x1, 0, OPENING.z0); quads[quads.length - 1].u.set(0.25, 0, 0);
vwall('plaster', x1 + 0.25, OPENING.z1, -0.25, 0, 0, OPENING.h);
wall('plaster', V(x1, OPENING.h, OPENING.z0), V(0.25, 0, 0), V(0, 0, 3), 16);
// cuisine
const K = KITCHEN;
vwall('plaster', K.x0, K.z0, K.x1 - K.x0, 0, 0, K.h);
vwall('plaster', K.x1, K.z0, 0, K.z1 - K.z0, 0, K.h);
vwall('plaster', K.x1, K.z1, K.x0 - K.x1, 0, 0, K.h);
vwall('plaster', K.x0, OPENING.z0, 0, K.z0 - OPENING.z0, 0, K.h);
vwall('plaster', K.x0, K.z1, 0, OPENING.z1 - K.z1, 0, K.h);
vwall('plaster', K.x0, OPENING.z1, 0, -3, OPENING.h, K.h);

/* ------------------------------------------------------------- cheminée */
const fx = x0 + FIREPLACE.d; // nu avant du foyer
const bx = x0 + FIREPLACE.breast; // nu avant de la hotte
const ox0 = 0.36, ox1 = 1.64, oy0 = 0.12, oy1 = 0.94; // ouverture (Z, Y)
vwall('brick', bx, fz1, 0, -FIREPLACE.w, FIREPLACE.mantel, h);
vwall('brick', bx, fz0, -FIREPLACE.breast, 0, FIREPLACE.mantel, h);
vwall('brick', x0, fz1, FIREPLACE.breast, 0, FIREPLACE.mantel, h);
vwall('brick', fx, fz1, 0, ox1 - fz1, 0, 1.2, 20);
vwall('brick', fx, ox0, 0, fz0 - ox0, 0, 1.2, 20);
vwall('brick', fx, ox1, 0, ox0 - ox1, 0, oy0, 20);
vwall('brick', fx, ox1, 0, ox0 - ox1, oy1, 1.2, 20);
vwall('brick', fx, fz0, -FIREPLACE.d, 0, 0, 1.2);
vwall('brick', x0, fz1, FIREPLACE.d, 0, 0, 1.2);
const bk = x0 + 0.06;
vwall('soot', bk, ox1, 0, ox0 - ox1, oy0, oy1, 20);
vwall('soot', bk, ox0, fx - bk, 0, oy0, oy1, 20);
vwall('soot', fx, ox1, bk - fx, 0, oy0, oy1, 20);
wall('soot', V(bk, oy0, ox1), V(fx - bk, 0, 0), V(0, 0, ox0 - ox1), 20);
wall('soot', V(bk, oy1, ox0), V(fx - bk, 0, 0), V(0, 0, ox1 - ox0), 16);
slab('wood', [x0, fx + 0.1, 1.2, 1.3, fz0 - 0.12, fz1 + 0.12], { grain: 'z', bevel: 0.018, seg: 0.2 });
slab('wood', [x0, fx + 0.05, 1.13, 1.2, fz0 - 0.06, fz1 + 0.06], { grain: 'z', bevel: 0.012, seg: 0.2 });
for (const z of [fz0 + 0.07, fz1 - 0.07]) slab('wood', [fx - 0.02, fx + 0.07, 0.92, 1.13, z - 0.06, z + 0.06], { bevel: 0.02 });
slab('gloss', [fx - 0.02, -4.98, 0, 0.035, 0.12, 1.88], { color: 0x3a3634, bevel: 0.008, seg: 0.2 });
// bûches sur leur grille
const R = rng(7);
for (let i = 0; i < 5; i++) {
  const l = 0.62 + R() * 0.2;
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(PI / 2 + (R() - 0.5) * 0.16, 0, (R() - 0.5) * 0.5, 'YXZ'));
  const row = i < 3 ? 0 : 1;
  put('soot', cyl(0.062, 0.055, l, 9), -5.68 + (row ? (i - 3.5) * 0.13 : (i - 1) * 0.14), 0.25 + row * 0.1, 1 + (R() - 0.5) * 0.12, { m });
}
for (const z of [0.72, 1.28]) slab('black', [-5.88, -5.46, 0.15, 0.175, z - 0.012, z + 0.012]);
for (let i = 0; i < 6; i++) slab('black', [-5.87 + i * 0.08, -5.855 + i * 0.08, 0.175, 0.19, 0.6, 1.4]);
// pare-feu : cadre et maille fine, trois volets
{
  const leaf = (ax: number, az: number, bx2: number, bz: number) => {
    const L = Math.hypot(bx2 - ax, bz - az);
    const m = new THREE.Matrix4().makeRotationY(Math.atan2(-(bz - az), bx2 - ax));
    const at = [(ax + bx2) / 2, (az + bz) / 2];
    const bar = (w: number, hh: number, px: number, py: number, t = 0.012, mat = 'black') =>
      put(mat, new THREE.BoxGeometry(w, hh, t), at[0], 0.02, at[1], { m: m.clone().multiply(new THREE.Matrix4().makeTranslation(px, py, 0)) });
    bar(L, 0.018, 0, 0.7); bar(L, 0.018, 0, 0.03);
    bar(0.018, 0.68, -L / 2 + 0.009, 0.36); bar(0.018, 0.68, L / 2 - 0.009, 0.36);
    const n = Math.round(L / 0.05);
    for (let i = 1; i < n; i++) bar(0.004, 0.66, -L / 2 + (L * i) / n, 0.36, 0.004);
    for (let i = 1; i < 5; i++) bar(L, 0.004, 0, 0.03 + i * 0.135, 0.004);
  };
  leaf(-5.15, 0.68, -5.15, 1.32);
  leaf(-5.34, 0.37, -5.15, 0.68);
  leaf(-5.15, 1.32, -5.34, 1.63);
  put('gold', new THREE.SphereGeometry(0.02, 10, 8), -5.15, 0.75, 0.68);
  put('gold', new THREE.SphereGeometry(0.02, 10, 8), -5.15, 0.75, 1.32);
}
// panier à bûches
await model(M('containers-and-storage', 'wicker_basket_01'), { m: compose(0, 0, 0, PI / 2, 1.42, 1.9, 1.45), at: { x: byId('logs').x, y: 0, z: byId('logs').z }, mats: { wicker_basket_01: 'basket' }, budget: 3600 });
for (let i = 0; i < 6; i++) {
  const m = new THREE.Matrix4().makeRotationX(PI / 2 + (R() - 0.5) * 0.12);
  put('wood', cyl(0.048 + R() * 0.012, 0.05, 0.42, 9), -5.8 + (i % 3) * 0.115, 0.13 + Math.floor(i / 3) * 0.1 + R() * 0.012, -0.55, { m, grain: 'z' });
}
// chaussettes suspendues au manteau
{
  const shape = new THREE.Shape();
  shape.moveTo(-0.065, 0); shape.lineTo(0.065, 0); shape.lineTo(0.06, -0.2);
  shape.bezierCurveTo(0.07, -0.27, 0.16, -0.27, 0.165, -0.33);
  shape.bezierCurveTo(0.165, -0.39, 0.05, -0.4, 0, -0.38);
  shape.bezierCurveTo(-0.07, -0.36, -0.06, -0.28, -0.06, -0.2);
  shape.closePath();
  const zs = [fz0 + 0.02, fz0 + 0.24, fz1 - 0.42, fz1 - 0.2];
  zs.forEach((z, i) => {
    const m = new THREE.Matrix4().makeRotationY(-PI / 2 + (i % 2 ? 0.08 : -0.06));
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: true, bevelSize: 0.016, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 7 });
    put(i % 2 ? 'check' : 'velvet', g, fx + 0.085, 1.12, z + 0.05, { m });
    slab('wool', [fx + 0.028, fx + 0.1, 1.06, 1.16, z - 0.03, z + 0.13], { bevel: 0.03 });
    slab('gold', [fx + 0.055, fx + 0.062, 1.15, 1.2, z + 0.045, z + 0.055]);
  });
}
// bougies du manteau
const candle = (name: string) => ({ brass_candleholders_01: 'candle1', brass_candleholders_02: 'candle2', brass_candleholders_03: null, brass_candleholders_candles: 'wax', brass_candleholders_flame: null, _: name });
const only = (n: string) => (node: string) => !node.includes(n);
await model(M('lighting', 'brass_candleholders'), { m: compose(0, 0, 0, PI / 2, 1), at: { x: -5.62, y: 1.3, z: 0.15 }, mats: candle('b') as never, skip: only('_02'), budget: 3200 });
await model(M('lighting', 'brass_candleholders'), { m: compose(0, 0, 0, PI / 2, 1), at: { x: -5.62, y: 1.3, z: 1.85 }, mats: candle('a') as never, skip: only('_02'), budget: 3200 });

/* ------------------------------------------------------------- boiseries */
const run = (axis: 'x' | 'z', a: number, b: number, at: number, dir: number, salon = true) => {
  const [lo, hi] = [Math.min(a, b), Math.max(a, b)];
  const bar = (y0: number, y1: number, t: number, grain: 'x' | 'z', mat = 'wood') =>
    slab(mat, axis === 'x' ? [lo, hi, y0, y1, Math.min(at, at + dir * t), Math.max(at, at + dir * t)] : [Math.min(at, at + dir * t), Math.max(at, at + dir * t), y0, y1, lo, hi], { grain, seg: 0.4 });
  bar(0, 0.14, 0.022, axis); bar(0.14, 0.155, 0.014, axis);
  if (!salon) return;
  bar(0.93, 0.985, 0.022, axis); bar(0.985, 1.015, 0.042, axis);
  bar(0.155, 0.235, 0.012, axis);
  const n = Math.max(1, Math.round((hi - lo) / 0.72));
  for (let i = 0; i <= n; i++) {
    const c = lo + ((hi - lo) * i) / n;
    const [p, q] = [Math.max(lo, c - 0.045), Math.min(hi, c + 0.045)];
    slab('wood', axis === 'x' ? [p, q, 0.155, 0.93, Math.min(at, at + dir * 0.012), Math.max(at, at + dir * 0.012)] : [Math.min(at, at + dir * 0.012), Math.max(at, at + dir * 0.012), 0.155, 0.93, p, q], { seg: 0.4 });
  }
  // corniche
  const c = (y0: number, y1: number, t: number) => slab('paint', axis === 'x' ? [lo, hi, y0, y1, Math.min(at, at + dir * t), Math.max(at, at + dir * t)] : [Math.min(at, at + dir * t), Math.max(at, at + dir * t), y0, y1, lo, hi], { color: 0xf3e6cd, seg: 0.5 });
  c(h - 0.06, h, 0.12); c(h - 0.13, h - 0.06, 0.06);
};
run('x', x0, BAY.x0 - 0.02, z0, 1); run('x', BAY.x1 + 0.02, x1, z0, 1);
run('z', fz1, z1, x0, 1); run('z', z0, fz0, x0, 1);
run('x', x0, dx0 - 0.09, z1, -1); run('x', dx1 + 0.09, x1, z1, -1);
run('z', z0, OPENING.z0 - 0.09, x1, -1); run('z', OPENING.z1 + 0.09, z1, x1, -1);
run('x', K.x0, 9.4, K.z0, 1, false); run('x', K.x0, 9.3, K.z1, -1, false);
// poutres
for (const x of [-3.9, 0, 3.9]) slab('wood', [x - 0.15, x + 0.15, h - 0.32, h, z0, z1], { grain: 'z', bevel: 0.025, seg: 0.4, offset: x });
// encadrement de l'ouverture cuisine
for (const z of [OPENING.z0, OPENING.z1]) slab('wood', [x1 - 0.03, x1 + 0.28, 0, OPENING.h, z === OPENING.z0 ? z - 0.09 : z, z === OPENING.z0 ? z : z + 0.09], { bevel: 0.012, seg: 0.4 });
slab('wood', [x1 - 0.03, x1 + 0.28, OPENING.h - 0.09, OPENING.h + 0.03, OPENING.z0 - 0.09, OPENING.z1 + 0.09], { grain: 'z', bevel: 0.012, seg: 0.4 });

/* ------------------------------------------------------------- baie vitrée */
{
  const zc = z0 - 0.1, t = 0.028;
  const post = (x: number, w: number, y0 = 0, y1 = BAY.h as number, z = zc) => slab('black', [x - w / 2, x + w / 2, y0, y1, z - t, z + t], { seg: 0.6 });
  const rail = (xa: number, xb: number, y: number, w: number, z = zc) => slab('black', [xa, xb, y - w / 2, y + w / 2, z - t, z + t], { seg: 0.6 });
  post(BAY.x0 + 0.03, 0.06); post(BAY.x1 - 0.03, 0.06); post(BAY.doorX0, 0.05);
  for (let i = 1; i < 4; i++) post(BAY.x0 + (i * (BAY.doorX0 - BAY.x0)) / 4, 0.04);
  rail(BAY.x0, BAY.x1, 0.03, 0.06); rail(BAY.x0, BAY.x1, BAY.h - 0.03, 0.06); rail(BAY.x0, BAY.x1, 3.05, 0.045);
  // vantail coulissant, légèrement en avant
  const zd = zc + 0.062;
  for (const x of [BAY.doorX0 + 0.03, BAY.doorX1 - 0.07]) post(x, 0.06, 0.06, 3.0, zd);
  rail(BAY.doorX0, BAY.doorX1 - 0.04, 0.09, 0.06, zd); rail(BAY.doorX0, BAY.doorX1 - 0.04, 2.98, 0.05, zd);
  slab('steel', [BAY.doorX0 + 0.02, BAY.doorX0 + 0.04, 0.9, 1.3, zd + 0.045, zd + 0.06], { bevel: 0.006 });
  for (const y of [0.95, 1.25]) slab('steel', [BAY.doorX0 + 0.024, BAY.doorX0 + 0.036, y - 0.01, y + 0.01, zd + 0.02, zd + 0.05]);
}
// rideaux
const curtain = (xa: number, xb: number, seed: number) => {
  const nx = 84, ny = 10, top = 4.62, r = rng(seed);
  const ph = r() * 6;
  const P: number[] = [], I: number[] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const u = i / nx, v = j / ny;
    const amp = 0.05 + 0.025 * v;
    P.push(xa + (xb - xa) * u + Math.sin(v * 3 + u * 4) * 0.006, top - v * (top - 0.015), z0 + 0.13 + Math.sin(u * PI * 2 * 7 + ph + Math.sin(v * 2.2) * 0.35) * amp + Math.sin(u * 9 + v * 2) * 0.012);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i;
    I.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  put('velvet', g);
};
curtain(-4.85, -3.98, 1); curtain(3.98, 4.85, 2);
put('black', cyl(0.016, 0.016, 9.9, 10, false, 12), 0, 4.66, z0 + 0.13, { m: new THREE.Matrix4().makeRotationZ(PI / 2) });
for (const x of [-4.98, 4.98]) put('gold', new THREE.SphereGeometry(0.045, 14, 10), x, 4.66, z0 + 0.13);
for (const x of [-4.9, 0, 4.9]) slab('black', [x - 0.012, x + 0.012, 4.64, 4.67, z0, z0 + 0.13]);

/* ------------------------------------------------------------- porte d'entrée */
{
  const z = z1 + 0.03;
  slab('wood', [dx0, dx1, 0, DOOR.h, z, z + 0.07], { seg: 0.3 });
  for (const [a, b] of [[0.12, 0.86], [1.0, 2.02]]) for (const s of [-1, 1]) {
    const c = s * 0.255;
    slab('wood', [c - 0.19, c + 0.19, a, b, z - 0.014, z], { seg: 0.4 });
    slab('wood', [c - 0.15, c + 0.15, a + 0.04, b - 0.04, z - 0.026, z - 0.012], { bevel: 0.01, seg: 0.4 });
  }
  for (const s of [-1, 1]) slab('wood', [s < 0 ? dx0 - 0.09 : dx1, s < 0 ? dx0 : dx1 + 0.09, 0, DOOR.h + 0.09, z1 - 0.035, z1 + 0.03], { bevel: 0.01, seg: 0.4 });
  slab('wood', [dx0 - 0.09, dx1 + 0.09, DOOR.h, DOOR.h + 0.1, z1 - 0.045, z1 + 0.03], { grain: 'x', bevel: 0.01, seg: 0.4 });
  put('gold', cyl(0.026, 0.026, 0.012, 16), 0.46, 1.03, z - 0.008, { m: new THREE.Matrix4().makeRotationX(PI / 2) });
  put('gold', cyl(0.009, 0.009, 0.05, 10), 0.46, 1.03, z - 0.035, { m: new THREE.Matrix4().makeRotationX(PI / 2) });
  slab('gold', [0.34, 0.47, 1.02, 1.04, z - 0.07, z - 0.05], { bevel: 0.008 });
  slab('wool', [-0.45, 0.45, 0, 0.018, 4.1, 4.72], { bevel: 0.006, seg: 0.2 }); // paillasson
}

/* ------------------------------------------------------------- mobilier */
await model(M('furniture', 'Sofa_01'), { m: compose(0, 0, 0, -PI / 2, SOFA.d / 1.572, SOFA.h / 0.8, SOFA.w / 0.66), at: { x: SOFA.x, y: 0, z: SOFA.z }, mats: { Sofa_01: 'sofa' } });
const sofaParts = parts.filter((p) => p.mat === 'sofa');
await model(M('furniture', 'modern_coffee_table_01'), { m: compose(0, 0, 0, 0, TABLE.w / 0.6, TABLE.h / 0.39, 1), at: { x: TABLE.x, y: 0.012, z: TABLE.z }, mats: { modern_coffee_table_01: 'ctable' }, budget: 3000 });
await model(M('furniture', 'vintage_cabinet_01'), { m: compose(0, 0, 0, -PI / 2, 1), at: { x: byId('cabinet').x, y: 0, z: byId('cabinet').z }, mats: { vintage_cabinet_01_a: 'cab_a', vintage_cabinet_01_b: 'cab_b', vintage_cabinet_01_glass: null }, budget: 15000 });
await model(M('lighting', 'Chandelier_03'), { m: compose(0, 0, 0, 0, 1.45), at: { x: 0, y: h - 0.32 - 1.51, z: 0 }, mats: { Chandelier_03: 'chandelier', Chandelier_03_glass: null }, budget: 13000 });
await model(M('decor-and-art', 'fancy_picture_frame_01'), { m: compose(0, 0, 0, PI, 2.1), at: { x: -3.5, y: 2.35, z: z1 - 0.03, centerY: true }, mats: { fancy_picture_frame_01: 'frame1', fancy_picture_frame_01_canvas: 'canvas1' } });
await model(M('decor-and-art', 'hanging_picture_frame_02'), { m: compose(0, 0, 0, PI, 1.7), at: { x: 3.4, y: 2.2, z: z1 - 0.03, centerY: true }, mats: { hanging_picture_frame_02: 'frame2', hanging_picture_frame_02_artwork: null, hanging_picture_frame_02_glass: null }, budget: 1600 });
for (const [id, ry, s] of [['plant-ne', 0.6, 1.05], ['plant-sw', 2.4, 1.05]] as const) {
  const f = byId(id);
  await model(M('nature-5', 'potted_plant_02'), { m: compose(0, 0, 0, ry, s), at: { x: f.x, y: 0, z: f.z }, mats: { potted_plant_02_pot: 'pot', potted_plant_02_leaves: 'leaves' }, skip: (n) => n.includes('dirt'), budget: 9000 });
  put('paint', cyl(0.2, 0.2, 0.01, 18), f.x, 0.3, f.z, { color: 0x2a1c12 });
}
// tableau : la forêt enneigée, dans son cadre blanc
{
  const box = parts.filter((p) => p.mat === 'frame2').reduce((b, p) => b.union(new THREE.Box3().setFromBufferAttribute(p.geo.attributes.position as THREE.BufferAttribute)), new THREE.Box3());
  const w = box.max.x - box.min.x, hh = box.max.y - box.min.y;
  put('canvas2', new THREE.PlaneGeometry(w * 0.86, hh * 0.79).rotateY(PI), (box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, box.min.z + 0.022, { keepUV: true });
  console.log('Cadre blanc :', w.toFixed(2), hh.toFixed(2), (box.max.z - box.min.z).toFixed(3));
}
// tapis
wall('rug', V(-4.68, 0.014, 2.52), V(3.5, 0, 0), V(0, 0, -3.02), 20, true);
slab('paint', [-4.68, -1.18, 0, 0.0135, -0.5, 2.52], { color: 0xd8c9ab, seg: 0.6 });
// lampadaire
{
  const { x, z } = byId('lamp');
  put('black', cyl(0.16, 0.15, 0.025, 28), x, 0.0125, z);
  put('black', cyl(0.011, 0.011, 1.45, 10, false, 5), x, 0.74, z);
  put('shade', cyl(0.18, 0.13, 0.26, 30, true, 3), x, 1.56, z, { noShadow: true });
  put('bulb', new THREE.SphereGeometry(0.035, 12, 8), x, 1.52, z, { noShadow: true });
}
// objets posés sur la table : cartes et stylo
{
  const top = TABLE.h + 0.012;
  const cards = [[-3.42, 0.92, 0.2, 0xe9dcc0], [-3.38, 0.95, -0.35, 0xa7343a], [-3.45, 0.89, 0.75, 0x2f5b45], [-3.31, 1.5, -0.12, 0xf3ead6], [-3.47, 1.46, 0.3, 0xc99a3d]];
  cards.forEach(([x, z, r, c], i) => put('paint', new THREE.BoxGeometry(0.115, 0.0025, 0.16), x, top + 0.003 + i * 0.0027, z, { m: new THREE.Matrix4().makeRotationY(r), color: c }));
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(PI / 2, 0.5, 0, 'YXZ'));
  put('gloss', cyl(0.0055, 0.0055, 0.125, 10), -3.27, top + 0.02, 1.5, { m, color: 0x1a2744 });
  put('gold', cyl(0.0058, 0.001, 0.02, 10), -3.27 + Math.sin(0.5) * 0.072, top + 0.02, 1.5 + Math.cos(0.5) * 0.072, { m });
  // tasse et soucoupe
  const piece = (k: string) => ({ mats: { tea_set_01: 'tea' }, skip: (n: string) => !n.endsWith(k), budget: 1100 });
  await model(M('food-and-kitchen', 'tea_set_01'), { m: compose(0, 0, 0, 0.7, 1.1), at: { x: -3.56, y: top, z: 1.2 }, ...piece('saucer_circular_04') });
  await model(M('food-and-kitchen', 'tea_set_01'), { m: compose(0, 0, 0, 0.7, 1.1), at: { x: -3.56, y: top + 0.007, z: 1.2 }, ...piece('cup_small_01') });
}
// coussins et plaid
const pillow = (mat: string, x: number, y: number, z: number, s: number, e: THREE.Euler) => {
  const n = 12, P: number[] = [], I: number[] = [], U: number[] = [];
  for (const side of [1, -1]) for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const u = (i / n) * 2 - 1, v = (j / n) * 2 - 1;
    const pinch = 1 - 0.09 * (u * u * (1 - v * v) + v * v * (1 - u * u)) ;
    P.push(u * pinch * s, v * pinch * s, side * s * 0.36 * Math.pow(Math.max(0, (1 - u ** 4) * (1 - v ** 4)), 0.42));
    U.push(u * s, v * s);
  }
  const N = (n + 1) ** 2;
  for (let k = 0; k < 2; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = k * N + j * (n + 1) + i;
    k ? I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2) : I.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U.map((k) => k / (MATERIALS[mat].scale ?? 1)), 2));
  g.setIndex(I); g.computeVertexNormals();
  put(mat, g, x, y, z, { keepUV: true, m: new THREE.Matrix4().makeRotationFromEuler(e) });
};
const ray = new THREE.Raycaster();
const sofaMesh = new THREE.Mesh(mergeGeometries(sofaParts.map((p) => { const g = p.geo.clone(); return g; })), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
const topOf = (x: number, z: number) => {
  ray.set(V(x, 2, z), V(0, -1, 0));
  return ray.intersectObject(sofaMesh)[0]?.point.y ?? 0;
};
const seatY = topOf(-1.95, 1.2);
console.log('Assise du canapé :', seatY.toFixed(3), ' dossier :', topOf(-1.42, 1.2).toFixed(3));
pillow('velvet', -1.66, seatY + 0.2, 0.42, 0.21, new THREE.Euler(0, -PI / 2 - 0.12, 0.05, 'YXZ').set(-0.28, -PI / 2 + 0.2, 0.06, 'YXZ'));
pillow('wool', -1.72, seatY + 0.18, 0.72, 0.18, new THREE.Euler(-0.35, -PI / 2 - 0.15, -0.12, 'YXZ'));
pillow('check', -1.67, seatY + 0.2, 2.05, 0.2, new THREE.Euler(-0.28, -PI / 2 - 0.22, 0.05, 'YXZ'));
{
  // plaid : chaque point est posé sur le canapé par lancer de rayon
  const nz = 16, prof: [number, number][] = [];
  for (let i = 0; i <= 26; i++) prof.push([-2.1 + i * 0.031, 0]);
  const P: number[] = [], I: number[] = [], U: number[] = [];
  let cols = 0;
  for (let j = 0; j <= nz; j++) {
    const z = 1.32 + (j / nz) * 0.5;
    const pts: [number, number][] = [];
    let last = topOf(-2.1, z);
    for (const [x] of prof) {
      let y = topOf(x, z);
      if (y < 0.35) y = last - 0.02;
      last = Math.max(y, last - 0.12);
      pts.push([x, last + 0.012 + Math.sin(j * 1.3 + x * 11) * 0.003]);
    }
    const end = pts[pts.length - 1];
    for (let k = 1; k <= 8; k++) pts.push([Math.max(end[0], -1.29) + 0.004 * k + Math.sin(j * 0.9) * 0.006, end[1] - k * 0.055]);
    let l = 0;
    pts.forEach((p, i) => {
      if (i) l += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      P.push(p[0], p[1], z + Math.sin(l * 7) * 0.008);
      U.push((j / nz) * 0.5 / 0.42, l / 0.42);
    });
    cols = pts.length;
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < cols - 1; i++) {
    const a = j * cols + i;
    I.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I); g.computeVertexNormals();
  put('check', g, 0, 0, 0, { keepUV: true });
}

/* ------------------------------------------------------------- pied du sapin */
{
  const { x, z } = TREE;
  const g = cyl(0.27, 0.34, 0.46, 14, true, 4);
  put('wood', g, x, 0.24, z);
  put('paint', cyl(0.32, 0.32, 0.01, 18), x, 0.43, z, { color: 0x24180f });
  for (const y of [0.1, 0.38]) put('black', new THREE.CylinderGeometry(0.283 + (y - 0.1) * 0.16, 0.278 + (y - 0.1) * 0.16, 0.03, 28, 1, true), x, y, z);
  put('soot', cyl(0.065, 0.018, 3.55, 10, false, 8), x, 2.2, z);
  // cadeaux : placés sans se toucher
  const r = rng(11), placed: [number, number, number][] = [];
  const wrap: [string, number][] = [['paint', 0x7d1f25], ['check', 0], ['paint', 0xe9dcc0], ['velvet', 0], ['paint', 0x24523f], ['paint', 0xc9a24d], ['check', 0], ['paint', 0x1f3556], ['paint', 0xe9dcc0], ['velvet', 0], ['paint', 0x24523f]];
  let k = 0;
  for (let n = 0; n < 4000 && k < wrap.length; n++) {
    const s = 0.11 + r() * 0.075, a = r() * PI * 2, d = 0.4 + s * 1.2 + r() * (0.72 - s * 1.6);
    const [px, pz] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
    if (d + s * 1.3 > 1.24 || placed.some((q) => Math.hypot(q[0] - px, q[1] - pz) < q[2] + s * 1.36)) continue;
    placed.push([px, pz, s * 1.36]);
    const hh = s * (0.9 + r() * 0.9), ry = r() * 3, sd = s * (0.8 + r() * 0.35);
    const m = new THREE.Matrix4().makeRotationY(ry);
    const [mat, color] = wrap[k++];
    const ribbon = mat === 'paint' && color !== 0xe9dcc0 && color !== 0xc9a24d ? 0xe2c27a : mat === 'paint' ? 0x8f2027 : 0xeadfc6;
    put(mat, new THREE.BoxGeometry(s * 2, hh, sd * 2, 2, 2, 2), px, hh / 2, pz, { m, color });
    put('gloss', new THREE.BoxGeometry(s * 2.02, hh * 1.01, 0.028), px, hh / 2 + 0.001, pz, { m, color: ribbon });
    put('gloss', new THREE.BoxGeometry(0.028, hh * 1.01, sd * 2.02), px, hh / 2 + 0.001, pz, { m, color: ribbon });
    for (const sg of [-1, 1]) {
      const b = new THREE.TorusGeometry(0.034, 0.009, 5, 12);
      b.scale(1, 0.72, 1.6);
      put('gloss', b, px, hh + 0.022, pz, { m: m.clone().multiply(new THREE.Matrix4().makeTranslation(sg * 0.034, 0, 0)).multiply(new THREE.Matrix4().makeRotationZ(sg * 0.35)), color: ribbon });
    }
  }
  console.log(`${k} cadeaux posés`);
  // voie ferrée
  for (const rr of [TRAIN.r - 0.045, TRAIN.r + 0.045]) put('steel', new THREE.TorusGeometry(rr, 0.006, 5, 120).rotateX(PI / 2), x, 0.031, z);
  for (let i = 0; i < 72; i++) put('wood', new THREE.BoxGeometry(0.15, 0.014, 0.034), x + Math.cos((i / 72) * PI * 2) * TRAIN.r, 0.016, z + Math.sin((i / 72) * PI * 2) * TRAIN.r, { m: new THREE.Matrix4().makeRotationY((-i / 72) * PI * 2), grain: 'x' });
}

/* ------------------------------------------------------------- poste du train */
{
  const { x, z, h: H } = STATION;
  put('wood', cyl(0.12, 0.11, 0.04, 20), x, 0.02, z);
  put('black', cyl(0.024, 0.02, H - 0.1, 12, false, 4), x, H / 2, z);
  put('gloss', cyl(0.095, 0.085, 0.07, 24), x, H - 0.045, z, { color: 0x24523f });
  put('gold', cyl(0.098, 0.098, 0.012, 24), x, H - 0.006, z);
}

/* ------------------------------------------------------------- cuisine */
{
  const sage = 0x6d7f6c, dark = 0x23262b;
  const cx0 = 9.4, st0 = 0.35, st1 = 0.87;
  const front = (za: number, zb: number, xf: number, dir: number, y0: number, y1: number, color: number, knob = true) => {
    const g = 0.004;
    slab('paint', [Math.min(xf, xf + dir * 0.02), Math.max(xf, xf + dir * 0.02), y0 + g, y1 - g, za + g, zb - g], { color, seg: 0.4 });
    for (const [a, b, c, d] of [[za + 0.012, zb - 0.012, y0 + 0.012, y0 + 0.07], [za + 0.012, zb - 0.012, y1 - 0.07, y1 - 0.012], [za + 0.012, za + 0.065, y0 + 0.07, y1 - 0.07], [zb - 0.065, zb - 0.012, y0 + 0.07, y1 - 0.07]])
      slab('paint', [Math.min(xf + dir * 0.02, xf + dir * 0.028), Math.max(xf + dir * 0.02, xf + dir * 0.028), c, d, a, b], { color, seg: 0.6 });
    if (knob) slab('gold', [Math.min(xf + dir * 0.03, xf + dir * 0.05), Math.max(xf + dir * 0.03, xf + dir * 0.05), (y0 + y1) / 2 + (y1 - y0 > 0.4 ? 0.12 : -0.006), (y0 + y1) / 2 + (y1 - y0 > 0.4 ? 0.27 : 0.006), (za + zb) / 2 - (y1 - y0 > 0.4 ? 0.006 : 0.07), (za + zb) / 2 + (y1 - y0 > 0.4 ? 0.006 : 0.07)], { bevel: 0.005 });
  };
  for (const [a, b] of [[-1, st0], [st1, 4.29]]) {
    slab('paint', [cx0 + 0.03, K.x1, 0.1, 0.88, a, b], { color: sage, seg: 0.4 });
    slab('paint', [cx0 + 0.08, K.x1, 0, 0.1, a, b], { color: dark, seg: 0.6 });
    slab('wood', [cx0 - 0.02, K.x1, 0.88, 0.92, a, b], { grain: 'z', bevel: 0.006, seg: 0.25 });
    const n = Math.round((b - a) / 0.56);
    for (let i = 0; i < n; i++) {
      const [p, q] = [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n];
      front(p, q, cx0 + 0.03, -1, 0.1, 0.68, sage);
      front(p, q, cx0 + 0.03, -1, 0.69, 0.87, sage);
    }
  }
  await model(M('electronics-and-appliances', 'electric_stove'), { m: compose(0, 0, 0, -PI / 2, 1.0, 1.06, 0.98), at: { x: 9.69, y: 0, z: (st0 + st1) / 2 }, mats: { electric_stove: 'stove', electric_stove_glass: null }, budget: 5000 });
  slab('black', [9.55, K.x1, 1.72, 1.86, st0 - 0.08, st1 + 0.08], { bevel: 0.01, seg: 0.2 });
  slab('black', [9.72, K.x1, 1.86, K.h, (st0 + st1) / 2 - 0.14, (st0 + st1) / 2 + 0.14], { seg: 0.3 });
  // crédence
  const r = rng(5);
  for (let j = 0; j < 7; j++) for (let i = 0; i < 27; i++) {
    const za = -1 + i * 0.2 + (j % 2 ? 0.1 : 0) - 0.05;
    const [a, b] = [Math.max(-1, za), Math.min(4.29, za + 0.196)];
    if (b - a < 0.02) continue;
    const k = 0.93 + r() * 0.07;
    put('gloss', new THREE.BoxGeometry(0.01, 0.086, b - a), K.x1 - 0.005, 0.965 + j * 0.09, (a + b) / 2, { color: new THREE.Color(0xf1ead9).multiplyScalar(k).getHex() });
  }
  // étagères
  for (const [a, b] of [[-0.95, 0.1], [1.15, 4.1]]) for (const y of [1.72, 2.12]) {
    slab('wood', [9.74, K.x1, y, y + 0.032, a, b], { grain: 'z', bevel: 0.005, seg: 0.3 });
    for (const z of [a + 0.15, b - 0.15]) slab('black', [9.8, K.x1, y - 0.012, y, z - 0.01, z + 0.01]);
  }
  const pot = (x: number, y: number, z: number, rr: number, hh: number, color: number) => put('gloss', cyl(rr * 0.82, rr, hh, 18), x, y + hh / 2, z, { color });
  const col = [0xd9cdb4, 0x7f3a33, 0x4f6a5c, 0xe8dfcc, 0x2f3f56];
  for (let i = 0; i < 9; i++) pot(9.87, 1.752, 1.35 + i * 0.29 + r() * 0.05, 0.045 + r() * 0.025, 0.1 + r() * 0.1, col[i % 5]);
  for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) put('gloss', cyl(0.05, 0.085, 0.012, 20), 9.86, 2.16 + k * 0.014, 1.4 + i * 0.34, { color: i % 2 ? 0xf1ead9 : 0xb9c4bb });
  for (let i = 0; i < 3; i++) pot(9.87, 1.752, -0.75 + i * 0.28, 0.05, 0.16, col[(i + 2) % 5]);
  await model(M('food-and-kitchen', 'brass_pot_01'), { m: compose(0, 0, 0, 0.4, 0.8), at: { x: 9.6, y: 0.915, z: 0.47 }, mats: { brass_pot_01: 'pan' }, budget: 1500 });
  await model(M('food-and-kitchen', 'wooden_cutting_board'), { m: compose(0, 0, 0, 0.3, 1), at: { x: 9.66, y: 0.92, z: 1.35 }, mats: { wooden_cutting_board: 'board' }, budget: 400 });
  // évier
  slab('steel', [9.48, 9.92, 0.921, 0.926, 2.2, 2.9], { bevel: 0.002 });
  slab('black', [9.53, 9.87, 0.927, 0.928, 2.25, 2.85]);
  put('steel', cyl(0.014, 0.014, 0.3, 12), 9.93, 1.07, 2.55);
  put('steel', new THREE.TorusGeometry(0.09, 0.012, 8, 14, PI).rotateY(0), 9.84, 1.22, 2.55);
  put('steel', cyl(0.012, 0.012, 0.06, 10), 9.75, 1.19, 2.55);
  // réfrigérateur rétro
  slab('gloss', [9.32, K.x1, 0.06, 2.03, 4.32, 4.98], { color: 0xe6d9bd, bevel: 0.06, seg: 0.25 });
  slab('gloss', [9.29, 9.36, 0.1, 1.3, 4.335, 4.965], { color: 0xe6d9bd, bevel: 0.03, seg: 0.3 });
  slab('gloss', [9.29, 9.36, 1.32, 2.0, 4.335, 4.965], { color: 0xe6d9bd, bevel: 0.03, seg: 0.3 });
  for (const [a, b] of [[0.85, 1.2], [1.4, 1.65]]) slab('steel', [9.25, 9.27, a, b, 4.42, 4.44], { bevel: 0.008 });
  for (const z of [4.4, 4.9]) put('black', cyl(0.025, 0.025, 0.07, 8), 9.5, 0.035, z);
  // îlot
  const f = byId('island');
  const [ix0, ix1, iz0, iz1] = [f.x - 0.4, f.x + 0.4, f.z - 0.92, f.z + 0.92];
  slab('paint', [ix0 + 0.18, ix1, 0.08, 0.88, iz0, iz1], { color: 0x2f4a40, seg: 0.3 });
  slab('paint', [ix0 + 0.22, ix1 - 0.04, 0, 0.08, iz0 + 0.04, iz1 - 0.04], { color: dark, seg: 0.6 });
  slab('wood', [ix0 - 0.02, ix1 + 0.02, 0.875, 0.925, iz0 - 0.02, iz1 + 0.02], { grain: 'z', bevel: 0.008, seg: 0.2 });
  for (let i = 0; i < 3; i++) front(iz0 + (i * 1.84) / 3, iz0 + ((i + 1) * 1.84) / 3, ix1, 1, 0.1, 0.86, 0x2f4a40);
  await model(M('food-and-kitchen', 'tea_set_01'), { m: compose(0, 0, 0, PI / 2, 1.15), at: { x: 8.12, y: 0.925, z: 1.65 }, mats: { tea_set_01: 'tea' }, budget: 6000 });
  for (const id of ['stool-1', 'stool-2']) await model(M('furniture', 'bar_chair_round_01'), { m: compose(0, 0, 0, -PI / 2, 0.98), at: { x: byId(id).x, y: 0, z: byId(id).z }, mats: { 'Bar Chair': 'stool' }, budget: 4500 });
  for (const z of [1.1, 2.1]) await model(M('lighting', 'modern_ceiling_lamp_01'), { m: compose(0, 0, 0, 0, 0.8, 1.28, 0.8), at: { x: 8.05, y: K.h - 1.21, z }, mats: { modern_ceiling_lamp_01: 'pendant', modern_ceiling_lamp_01_glass: 'pendant', modern_ceiling_globe: 'shade' }, budget: 2200 });
}

/* repères pour les flammes ajoutées en direct : ampoules du lustre, bougies */
{
  const cluster = (geos: THREE.BufferGeometry[], size: number) => {
    const c: { x: number; z: number; n: number; y: number }[] = [];
    for (const g of geos) for (let i = 0; i < g.attributes.position.count; i++) {
      const [px, py, pz] = [g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i)];
      const k = c.find((q) => Math.hypot(q.x / q.n - px, q.z / q.n - pz) < size);
      if (k) { k.x += px; k.z += pz; k.n++; k.y = Math.max(k.y, py); } else c.push({ x: px, z: pz, n: 1, y: py });
    }
    return c.map((k) => [k.x / k.n, k.y, k.z / k.n].map((v) => Math.round(v * 1000) / 1000));
  };
  const box = (geos: THREE.BufferGeometry[]) => geos.reduce((b, g) => b.union(new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute)), new THREE.Box3());
  const before = parts.length;
  await model(M('lighting', 'Chandelier_03'), { m: compose(0, 0, 0, 0, 1.45), mats: { Chandelier_03: 'chandelier', Chandelier_03_glass: 'bulb' } });
  const free = parts.splice(before);
  const posed = box(parts.filter((p) => p.mat === 'chandelier').map((p) => p.geo)), raw = box(free.filter((p) => p.mat === 'chandelier').map((p) => p.geo));
  const d = posed.getCenter(V(0, 0, 0)).sub(raw.getCenter(V(0, 0, 0)));
  const bulbs = cluster(free.filter((p) => p.mat === 'bulb').map((p) => p.geo), 0.09).map(([a, b, c]) => [a + d.x, b + d.y, c + d.z]);
  const candles = cluster(parts.filter((p) => p.mat === 'wax').map((p) => p.geo), 0.05);
  console.log(`${bulbs.length} ampoules, ${candles.length} bougies`);
  writeFileSync(`${OUT}anchors.json`, JSON.stringify({ bulbs, candles, seat: seatY }));
}
if (process.argv.includes('--anchors')) process.exit(0);

/* =================================================================== calcul */
// 1. atlas de la carte de lumière
const AW = 1024, AH = 512, PAD = 2;
type Chart = { q: (typeof quads)[number]; w: number; h: number; x: number; y: number };
const charts: Chart[] = quads.map((q) => ({ q, w: Math.max(3, Math.round(q.u.length() * q.density)), h: Math.max(3, Math.round(q.v.length() * q.density)), x: 0, y: 0 }));
{
  let x = PAD, y = PAD, row = 0;
  for (const c of [...charts].sort((a, b) => b.h - a.h)) {
    if (x + c.w + PAD > AW) { x = PAD; y += row + PAD * 2; row = 0; }
    c.x = x; c.y = y; x += c.w + PAD * 2; row = Math.max(row, c.h);
    if (y + c.h + PAD > AH) throw new Error('Atlas de lumière trop petit');
  }
  console.log(`Atlas : ${y + row}/${AH} lignes`);
}
// 2. géométries des grands panneaux
type Shell = { mat: string; geo: THREE.BufferGeometry };
const shells: Shell[] = charts.map((c) => {
  const { q } = c;
  const n = q.u.clone().cross(q.v).normalize();
  const P: number[] = [], N: number[] = [], U: number[] = [], L: number[] = [];
  const s = MATERIALS[q.mat].scale ?? 1;
  for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const p = q.o.clone().addScaledVector(q.u, a).addScaledVector(q.v, b);
    P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z);
    if (q.uvFit) U.push(a, 1 - b);
    else if (Math.abs(n.y) > 0.5) U.push(p.x / s, p.z / s);
    else U.push((Math.abs(n.x) > 0.5 ? p.z : p.x) / s, -p.y / s);
    L.push((c.x + 0.5 + a * (c.w - 1)) / AW, (c.y + 0.5 + b * (c.h - 1)) / AH);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('uv1', new THREE.Float32BufferAttribute(L, 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return { mat: q.mat, geo: g };
});
// 3. soupe de triangles pour le lancer de rayons
const tri: number[] = [], alb: number[] = [];
const feed = (mat: string, g: THREE.BufferGeometry) => {
  const def = MATERIALS[mat];
  if (def.emissive && mat !== 'wax') return;
  const p = g.attributes.position, c = g.attributes.color, I = g.index!;
  for (let i = 0; i < I.count; i += 3) {
    for (let k = 0; k < 3; k++) { const j = I.getX(i + k); tri.push(p.getX(j), p.getY(j), p.getZ(j)); }
    const j = I.getX(i);
    alb.push(...(c && def.vcolor ? [c.getX(j), c.getY(j), c.getZ(j)] : def.alb));
  }
};
shells.forEach((s) => feed(s.mat, s.geo));
parts.forEach((p) => feed(p.mat, p.geo));
// silhouette du sapin et des murs extérieurs (occultation seulement)
for (let i = 0; i < 7; i++) {
  const y = 0.75 + i * 0.5, r = (1.1 * (4.2 - y)) / 3.5;
  const g = new THREE.ConeGeometry(r, 0.7, 14, 1, true).translate(TREE.x, y + 0.2, TREE.z);
  const p = g.attributes.position, I = g.index!;
  for (let k = 0; k < I.count; k++) tri.push(p.getX(I.getX(k)), p.getY(I.getX(k)), p.getZ(I.getX(k)));
  for (let k = 0; k < I.count / 3; k++) alb.push(0.05, 0.09, 0.03);
}
// 4. échantillons
const pos: number[] = [], nrm: number[] = [];
const texels: number[] = [];
for (const c of charts) {
  const n = c.q.u.clone().cross(c.q.v).normalize();
  for (let j = 0; j < c.h; j++) for (let i = 0; i < c.w; i++) {
    const a = Math.min(0.998, Math.max(0.002, i / (c.w - 1))), b = Math.min(0.998, Math.max(0.002, j / (c.h - 1)));
    const p = c.q.o.clone().addScaledVector(c.q.u, a).addScaledVector(c.q.v, b);
    pos.push(p.x, p.y, p.z); nrm.push(n.x, n.y, n.z);
    texels.push((c.y + j) * AW + c.x + i);
  }
}
const nTexel = texels.length;
const byMat = new Map<string, THREE.BufferGeometry[]>();
for (const p of parts) {
  if (p.geo.attributes.uv1) p.geo.deleteAttribute('uv1');
  const k = p.noShadow || MATERIALS[p.mat].emissive ? `${p.mat}~` : p.mat;
  byMat.set(k, [...(byMat.get(k) ?? []), p.geo]);
}
const merged = [...byMat].map(([k, list]) => ({ key: k, mat: k.replace('~', ''), geo: mergeGeometries(list)!, first: 0 }));
for (const m of merged) {
  m.first = pos.length / 3;
  pos.push(...[]);
  const p = m.geo.attributes.position, n = m.geo.attributes.normal;
  for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nrm.push(n.getX(i), n.getY(i), n.getZ(i)); }
}
const count = pos.length / 3;
console.log(`${tri.length / 9} triangles, ${nTexel} points de carte, ${count - nTexel} sommets`);

const share = (a: number[]) => { const s = new SharedArrayBuffer(a.length * 4); new Float32Array(s).set(a); return s; };
const sTri = share(tri), sAlb = share(alb), sPos = share(pos), sNrm = share(nrm);
const sOut = new SharedArrayBuffer(count * 16);
const cursor = new SharedArrayBuffer(8);
const threads = Math.max(1, cpus().length);
const t0 = Date.now();
await Promise.all(Array.from({ length: threads }, () => new Promise<void>((ok, ko) => {
  const w = new Worker(new URL('./bake-worker.ts', import.meta.url), { workerData: { sTri, sAlb, sPos, sNrm, sOut, cursor, count, nTexel, rays: FAST ? [12, 8] : [100, 49] } });
  w.on('error', ko); w.on('exit', () => ok());
  w.on('message', (m) => console.log(m));
})));
console.log(`Lumière calculée en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
const E = new Float32Array(sOut);

// 5. carte : lissage par panneau, débordement, écriture
const A = new Float32Array(AW * AH * 4).fill(-1);
for (let i = 0; i < nTexel; i++) A.set(E.subarray(i * 4, i * 4 + 4), texels[i] * 4);
// points isolés : ramenés à la médiane de leur voisinage
for (const c of charts) {
  const src = A.slice();
  for (let j = 0; j < c.h; j++) for (let i = 0; i < c.w; i++) for (let k = 0; k < 4; k++) {
    const at = ((c.y + j) * AW + c.x + i) * 4 + k, near: number[] = [];
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && i + a >= 0 && i + a < c.w && j + b >= 0 && j + b < c.h) near.push(src[at + (b * AW + a) * 4]);
    near.sort((p, q) => p - q);
    A[at] = Math.min(src[at], (near[near.length >> 1] ?? src[at]) * 1.25 + 0.02);
  }
}
const B = A.slice();
for (let pass = 0; pass < 2; pass++) {
  const src = pass ? B.slice() : A;
  for (const c of charts) for (let j = 0; j < c.h; j++) for (let i = 0; i < c.w; i++) {
    const at = ((c.y + j) * AW + c.x + i) * 4;
    for (let k = 0; k < 4; k++) {
      let s = 0, w = 0;
      const ref = src[at + k];
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
        if (i + a < 0 || i + a >= c.w || j + b < 0 || j + b >= c.h) continue;
        const v = src[at + (b * AW + a) * 4 + k];
        const e = Math.exp(-(a * a + b * b) / 3 - ((Math.sqrt(v) - Math.sqrt(ref)) / 0.16) ** 2);
        s += v * e; w += e;
      }
      B[at + k] = s / w;
    }
  }
}
for (let n = 0; n < 4; n++) {
  const S = B.slice();
  for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) {
    const at = (y * AW + x) * 4;
    if (S[at] >= 0) continue;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [p, q] = [x + a, y + b];
      if (p < 0 || q < 0 || p >= AW || q >= AH || S[(q * AW + p) * 4] < 0) continue;
      for (let k = 0; k < 4; k++) B[at + k] = S[(q * AW + p) * 4 + k];
      break;
    }
  }
}
const enc = (v: number) => Math.round(255 * Math.min(1, Math.sqrt(Math.max(0, v) / BAKE_MAX)));
const encW = (v: number) => Math.round(255 * Math.min(1, Math.sqrt(Math.max(0, v) / Math.PI)));
const img = Buffer.alloc(AW * AH * 2 * 3);
for (let i = 0; i < AW * AH; i++) {
  img.set([enc(B[i * 4]), enc(B[i * 4 + 1]), enc(B[i * 4 + 2])], i * 3);
  const w = encW(B[i * 4 + 3]);
  img.set([w, w, w], (AW * AH + i) * 3);
}
await sharp(img, { raw: { width: AW, height: AH * 2, channels: 3 } }).webp({ lossless: true }).toFile(`${OUT}light.webp`);

// 6. écriture du GLB
const doc = new Document();
const buf = doc.createBuffer();
const scene = doc.createScene('house');
const emit = (name: string, mat: string, geo: THREE.BufferGeometry, light?: Uint8Array) => {
  const acc = (arr: Float32Array | Uint8Array | Uint32Array, type: 'VEC2' | 'VEC3' | 'VEC4' | 'SCALAR', norm = false) => doc.createAccessor().setArray(arr as never).setType(type).setNormalized(norm).setBuffer(buf);
  const prim = doc.createPrimitive().setIndices(acc(Uint32Array.from(geo.index!.array), 'SCALAR'))
    .setAttribute('POSITION', acc(geo.attributes.position.array as Float32Array, 'VEC3'))
    .setAttribute('NORMAL', acc(geo.attributes.normal.array as Float32Array, 'VEC3'))
    .setAttribute('TEXCOORD_0', acc(geo.attributes.uv.array as Float32Array, 'VEC2'))
    .setMaterial(doc.createMaterial(mat));
  if (geo.attributes.uv1) prim.setAttribute('TEXCOORD_1', acc(geo.attributes.uv1.array as Float32Array, 'VEC2'));
  if (light) prim.setAttribute('_LIGHT', acc(light, 'VEC4', true));
  if (MATERIALS[mat].vcolor) {
    const c = geo.attributes.color.array;
    const o = new Uint8Array((c.length / 3) * 4);
    for (let i = 0; i < c.length / 3; i++) o.set([Math.sqrt(c[i * 3]) * 255, Math.sqrt(c[i * 3 + 1]) * 255, Math.sqrt(c[i * 3 + 2]) * 255, 255], i * 4);
    prim.setAttribute('_TINT', acc(o, 'VEC4', true));
  }
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
};
let total = 0;
for (const m of merged) {
  const n = m.geo.attributes.position.count;
  const L = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const e = (m.first + i) * 4;
    L.set([enc(E[e]), enc(E[e + 1]), enc(E[e + 2]), encW(E[e + 3])], i * 4);
  }
  total += m.geo.index!.count / 3;
  console.log(`  ${m.key.padEnd(12)} ${String(m.geo.index!.count / 3).padStart(6)} tri`);
  emit(m.key, m.mat, m.geo, L);
}
const shellMat = new Map<string, THREE.BufferGeometry[]>();
for (const s of shells) shellMat.set(s.mat, [...(shellMat.get(s.mat) ?? []), s.geo]);
for (const [mat, list] of shellMat) emit(`shell_${mat}`, mat, mergeGeometries(list)!);
await MeshoptEncoder.ready;
await doc.transform(quantize({ quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 14 }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 14 }));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
void EXTMeshoptCompression;
const glb = await io.writeBinary(doc);
writeFileSync(`${OUT}house.glb`, glb);
console.log(`house.glb : ${(glb.length / 1024).toFixed(0)} Ko, ${total} triangles`);
