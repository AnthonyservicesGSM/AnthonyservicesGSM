/**
 * Fabrique media/avatar/ : femme.glb, homme.glb (corps, coiffures, vêtements, animations)
 * et les visages. Tout est modelé ici, sauf les mouvements (Mesh2Motion, CC0).
 *   npm run assets:sources   (une fois, pour les mouvements)
 *   npm run assets:avatars
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { Document, NodeIO, type Node as GNode } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, resample } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';
import { HAIRS, HIDE_ORDER, SHOES, SHORTS, SKINS, TOPS, type Gender } from '../src/player/wardrobe.ts';
import { add, before, both, box, cap, chain, count, ell, grow, join, levelAt, light, loft, minus, net, paint, ring, smooth, type F, type Layer, type Level, type P3, type Shape } from './sdf.ts';

const OUT = new URL('../../media/avatar/', import.meta.url).pathname;
const CLIPS = `${process.env.SALON_SOURCES ?? '/tmp/salon-sources'}/mesh2motion-app/static/assets/human/`;
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SK = JSON.parse(readFileSync(new URL('./skeleton.json', import.meta.url), 'utf8')) as { parents: Record<string, string | null> } & Record<Gender, Record<string, P3>>;
/** couleurs : les mêmes que le salon */
const W = 0xfafafa, BLUE = 0x0b3cf5, PINK = 0xff5fa2, RED = 0xe23b3b, GREEN = 0x1f8a55, GOLD = 0xffc94a, INK = 0x1b1d2b, SKY = 0x7fc4ff;
const FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb'];

/* ------------------------------------------------------------- silhouettes */
type Build = { scale: number; slim: number; trunk: Level[]; shoulder: number; arm: [number, number, number, number]; leg: [number, number, number, number, number]; hip: number; neck: number; finger: number; skull: P3; jaw: P3; chin: number };
const BUILD: Record<Gender, Build> = {
  femme: { scale: 1, slim: 0.02, shoulder: 0.04, arm: [0.039, 0.031, 0.031, 0.021], leg: [0.073, 0.047, 0.044, 0.044, 0.029], hip: 0.086, neck: 0.036, finger: 0.0074, skull: [0.116, 0.126, 0.124], jaw: [0.082, 0.07, 0.08], chin: 0.019,
    trunk: [[0.78, 0.112, 0.074, 0.012], [0.86, 0.148, 0.096, 0.006], [0.94, 0.133, 0.088, 0.004], [1.03, 0.103, 0.072, 0.004], [1.11, 0.108, 0.077, 0.01], [1.19, 0.121, 0.09, 0.018], [1.26, 0.116, 0.077, 0.01], [1.32, 0.078, 0.056, 0.004], [1.37, 0.042, 0.042, 0.004]] },
  homme: { scale: 0.95, slim: 0.012, shoulder: 0.049, arm: [0.048, 0.039, 0.039, 0.026], leg: [0.078, 0.053, 0.05, 0.05, 0.034], hip: 0.092, neck: 0.046, finger: 0.0088, skull: [0.118, 0.127, 0.126], jaw: [0.088, 0.072, 0.083], chin: 0.026,
    trunk: [[0.83, 0.108, 0.076, 0.006], [0.91, 0.138, 0.096, 0.002], [0.99, 0.128, 0.09, 0], [1.08, 0.119, 0.083, 0], [1.17, 0.132, 0.091, 0.006], [1.26, 0.149, 0.1, 0.01], [1.33, 0.142, 0.083, 0.004], [1.39, 0.086, 0.062, 0.004], [1.44, 0.05, 0.05, 0.006]] },
};
/** La moitié gauche suffit : |x| fait l'autre. */
const sym = (f: F): F => (x, y, z) => f(Math.abs(x), y, z);
const mix = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const off = (a: P3, x: number, y: number, z: number): P3 => [a[0] + x, a[1] + y, a[2] + z];
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

function figure(g: Gender) {
  const B = BUILD[g], H = Object.fromEntries(Object.entries(SK[g]).map(([k, v]) => [k, v.map((x, i) => x * B.scale - (i || !/^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/.test(k) ? 0 : Math.sign(x) * B.slim)) as unknown as P3])) as Record<string, P3>;
  const sh = H.upperarm_l, el = H.lowerarm_l, wr = H.hand_l, hip: P3 = [B.hip, H.thigh_l[1] - 0.03, H.thigh_l[2] - 0.004], kn = H.calf_l, an = H.foot_l, ba = H.ball_l, hb = H.head;
  const [a0, a1, a2, a3] = B.arm, [l0, l1, l2, l3, l4] = B.leg;
  const trunk = loft(B.trunk);
  const arm = (e = 0, k = 1): F => join(0.02, cap(sh, el, a0 * k + e, a1 * k + e), cap(el, wr, a2 * k + e, a3 * k + e));
  const calf = mix(kn, an, 0.3);
  const leg = (e = 0): F => join(0.012, cap(hip, kn, l0 + e, l1 + e), cap(kn, calf, l2 + e, l3 + e), cap(calf, an, l3 + e, l4 + e));
  const shoulder = join(0.03, ell(off(sh, -0.012, -0.004, 0), [B.shoulder * 1.05, B.shoulder, B.shoulder]), cap([0.03, sh[1] + 0.028, 0.004], sh, B.neck * 0.8, B.shoulder * 0.8));
  const palm = [H.index_01_l, H.middle_01_l, H.ring_01_l, H.pinky_01_l].map((p) => cap(mix(wr, p, 0.12), p, B.finger * 1.9, B.finger * 1.25));
  const tip = (f: string): P3 => { const a = H[`${f}_02_l`], b = H[`${f}_03_l`]; return mix(a, b, 1.95); };
  const digits = FINGERS.map((f) => { const r = B.finger * (f === 'thumb' ? 1.12 : f === 'pinky' ? 0.88 : 1); return chain([H[`${f}_01_l`], H[`${f}_02_l`], H[`${f}_03_l`], tip(f)], [r * 1.12, r, r * 0.94, r * 0.78]); });
  const thumb = cap(mix(wr, H.thumb_01_l, 0.25), H.thumb_01_l, B.finger * 1.6, B.finger * 1.35);
  const hand = join(0.007, join(0.014, cap(mix(el, wr, 0.8), wr, a3 * 1.02, a3 * 0.86), ...palm, thumb), ...digits);
  const foot = join(0.03, cap(an, [an[0], 0.03, an[2] - 0.01], l4, 0.029), cap([an[0], 0.03, an[2]], [ba[0], 0.02, ba[2]], 0.029, 0.02), cap([ba[0], 0.02, ba[2]], [ba[0] - 0.004, 0.017, ba[2] + 0.055], 0.026, 0.016));
  /* tête : crâne rond, joues pleines, menton fin */
  const h = (x: number, y: number, z: number): P3 => [hb[0] + x, hb[1] + y, hb[2] + z];
  const skull = ell(h(0, 0.11, 0.004), B.skull), chinY = -0.044;
  const headF = sym(join(0.055, skull, ell(h(0, 0.03, 0.028), B.jaw), ell(h(0.04, 0.026, 0.066), [0.043, 0.042, 0.046]), ell(h(0, chinY + B.chin, 0.077), [B.chin * 1.25, B.chin, B.chin])));
  const nose = join(0.012, ell(h(0, 0.03, 0.128), [0.0075, 0.007, 0.012]), ell(h(0, 0.04, 0.123), [0.005, 0.012, 0.008]));
  const ear = ell(h(0.111, 0.05, -0.004), [0.013, 0.031, 0.019]);
  const head = sym(join(0.012, join(0.02, headF, nose), ear));
  const neck = cap([0, H.neck_01[1] - 0.05, H.neck_01[2] + 0.004], [0, hb[1] + 0.02, hb[2] - 0.012], B.neck * 1.08, B.neck);
  const torso = sym(join(0.045, trunk, shoulder, neck));
  const body = sym(join(0.03, torso, join(0.02, arm(), join(0.03, leg(), foot))));
  const all = join(0.016, both(0.004, body, before(h(0, 0.04, 0), [0, 1, 0])), head);

  /* ------------------------------------------------- poids des articulations */
  const dTrunk = join(0.02, trunk, neck, head), dArm = join(0.01, arm(), hand), dLeg = join(0.01, leg(), foot);
  const knuckles = FINGERS.map((f) => [f, H[`${f}_01_l`], H[`${f}_02_l`], H[`${f}_03_l`], tip(f)] as const), seg = (p: THREE.Vector3, a: P3, b: P3) => { const d = V(...sub(b, a)); return p.clone().sub(V(...a)).dot(d) / d.lengthSq(); };
  const axis = (a: P3, b: P3, c: P3) => V(...sub(b, a)).normalize().add(V(...sub(c, b)).normalize()).normalize();
  const elbow = axis(sh, el, wr), knee = axis(hip, kn, an), wrist = V(...sub(wr, el)).normalize();
  const spine: [string, number, number][] = [['pelvis', 0, 0], ['spine_01', H.spine_01[1] + 0.01, 0.045], ['spine_02', H.spine_02[1] + 0.03, 0.045], ['spine_03', H.spine_03[1] + 0.02, 0.05], ['neck_01', H.neck_01[1] - 0.004, 0.03], ['head', hb[1] - 0.012, 0.03]];
  const skin = (x: number, y: number, z: number): [string, number][] => {
    const s = x >= 0 ? 'l' : 'r', X = Math.abs(x), p = V(X, y, z), d = [dTrunk(X, y, z), dArm(X, y, z), dLeg(X, y, z)];
    // au-dessus des épaules, seule la tête compte
    if (y > hb[1] - 0.03) d[1] = 1;
    const m = Math.min(...d), k = d.map((q) => Math.max(0, 1 - (q - m) / 0.05) ** 2), t = k[0] + k[1] + k[2], out = new Map<string, number>(), put = (b: string, v: number) => { if (v > 1e-4) out.set(b, (out.get(b) ?? 0) + v); };
    if (k[0]) {
      const w = k[0] / t, cl = smooth(X, 0.045, sh[0] - 0.02) * smooth(y, sh[1] - 0.12, sh[1] - 0.02) * (1 - smooth(y, sh[1] + 0.06, sh[1] + 0.1)) * 0.85;
      put(`clavicle_${s}`, w * cl);
      let rest = w * (1 - cl);
      for (let i = spine.length - 1; i > 0; i--) { const u = smooth(y, spine[i][1] - spine[i][2], spine[i][1] + spine[i][2]); put(spine[i][0], rest * u); rest *= 1 - u; }
      put('pelvis', rest);
    }
    if (k[1]) {
      const w = k[1] / t, e = smooth(p.clone().sub(V(...el)).dot(elbow), -0.035, 0.035), q = p.clone().sub(V(...wr)).dot(wrist), h2 = smooth(q, -0.02, 0.018);
      put(`upperarm_${s}`, w * (1 - e)); put(`lowerarm_${s}`, w * e * (1 - h2));
      let f = 0;
      if (h2 > 0.9) {
        let best = 1e3, pick = knuckles[0];
        knuckles.forEach((c, i) => { const v = digits[i](X, y, z); if (v < best) { best = v; pick = c; } });
        const u1 = seg(p, pick[1], pick[2]), u2 = seg(p, pick[2], pick[3]), u3 = seg(p, pick[3], pick[4]);
        f = smooth(u1, -0.35, 0.25); const f2 = smooth(u2, -0.25, 0.25), f3 = smooth(u3, -0.25, 0.25);
        put(`${pick[0]}_01_${s}`, w * h2 * f * (1 - f2)); put(`${pick[0]}_02_${s}`, w * h2 * f * f2 * (1 - f3)); put(`${pick[0]}_03_${s}`, w * h2 * f * f2 * f3);
      }
      put(`hand_${s}`, w * e * h2 * (1 - f));
    }
    if (k[2]) {
      const w = k[2] / t, e = smooth(p.clone().sub(V(...kn)).dot(knee), 0.055, -0.055), a = 1 - smooth(y, an[1] - 0.012, an[1] + 0.045), b = smooth(z, ba[2] - 0.022, ba[2] + 0.018) * a, down = 1 - smooth(p.clone().sub(V(...kn)).dot(knee), -0.055, 0.055);
      void e; put(`thigh_${s}`, w * down); put(`calf_${s}`, w * (1 - down) * (1 - a)); put(`foot_${s}`, w * (1 - down) * (a - b)); put(`ball_${s}`, w * (1 - down) * b);
    }
    return [...out].sort((a, b) => b[1] - a[1]).slice(0, 4);
  };
  return { g, B, H, sh, el, wr, hip, kn, an, ba, hb, h, trunk, arm, leg, shoulder, hand, foot, head, headF, neck, torso, body, all, skin, dTrunk, dArm, dLeg, calf };
}
type Fig = ReturnType<typeof figure>;
type Part = { f: F; lo: P3; hi: P3; cell: number; base: number; layers: Layer[]; tris: number; hem?: number; skin?: (x: number, y: number, z: number) => [string, number][] };
const both2 = (a: F, b: F): F => (x, y, z) => Math.max(a(x, y, z), b(x, y, z));
const either = (...f: F[]): F => (x, y, z) => Math.min(...f.map((q) => q(x, y, z)));
const flat = (d: F, e = 0.0015): F => (x, y, z) => d(x, y, z) - e; // la zone d'une pièce rapportée
const front: F = (_x, _y, z) => -z;
/** bande horizontale */
const band = (a: number, b: number): F => (_x, y) => Math.max(a - y, y - b);
/** bandes répétées de v : part colorée */
const every = (step: number, part: number, at = 0) => (v: number) => { const u = (((v - at) % step) + step) % step; return Math.abs(u - step / 2) - (step * part) / 2; };

/* ----------------------------------------------------------------- vêtements */
/** tronc élargi, sans la taille marquée ; hem : bas du vêtement */
function sack(F: Fig, ease: number, loose: number, hem: number, top: number): F {
  const L = F.B.trunk, chest = L[5], l: Level[] = [];
  for (let y = hem; y < top - 0.02; y += 0.045) { const [rx, rz, cz] = levelAt(L, y), k = y < chest[0] ? loose : 0; l.push([y, Math.max(rx, rx + (chest[1] + 0.004 - rx) * k) + ease, Math.max(rz, rz + (chest[2] - rz) * k) + ease, cz]); }
  const [rx, rz, cz] = levelAt(L, top); l.push([top, rx + ease * 0.7, rz + ease * 0.7, cz]);
  return loft(l, 0.012);
}
type Sleeve = { e: number; t: number; flare?: number; cuff?: number };
const armAt = (F: Fig, t: number): P3 => (t <= 1 ? mix(F.sh, F.el, t) : mix(F.el, F.wr, t - 1));
const armR = (F: Fig, t: number) => { const a = F.B.arm; return t <= 1 ? a[0] + (a[1] - a[0]) * t : a[2] + (a[3] - a[2]) * (t - 1); };
const armDir = (F: Fig, t: number) => (t <= 1 ? sub(F.el, F.sh) : sub(F.wr, F.el));
/** distance le long du bras, en « t » : 0 épaule, 1 coude, 2 poignet */
const armT = (F: Fig) => (x: number, y: number, z: number) => { const X = Math.abs(x), a = sub(F.el, F.sh), b = sub(F.wr, F.el), dot = (d: P3, o: P3) => ((X - o[0]) * d[0] + (y - o[1]) * d[1] + (z - o[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2), u = dot(a, F.sh); return u < 0.96 ? u : 1 + Math.max(-0.04, dot(b, F.el)); };
function shirt(F: Fig, o: { ease: number; loose: number; hem: number; sleeve: Sleeve; rib?: boolean; neck: number }): { f: F; sleeve: F; rib: F } {
  const { ease: e, sleeve: s } = o, end = armAt(F, s.t), d = armDir(F, s.t), top = F.H.neck_01[1] + o.neck;
  const long = s.t > 1, up = cap(F.sh, long ? F.el : armAt(F, 1), F.B.arm[0] + s.e, armR(F, 1) + s.e + (long ? 0 : s.flare ?? 0));
  let sleeve = long ? join(0.02, up, cap(F.el, armAt(F, Math.min(2.2, s.t + 0.2)), armR(F, 1) + s.e, armR(F, s.t) + s.e + (s.flare ?? 0))) : up;
  sleeve = both(0.006, sleeve, before(end, d));
  const cuff = s.cuff ? cap(armAt(F, s.t - s.cuff), end, armR(F, s.t) + s.e + (s.flare ?? 0) + (o.rib ? -0.003 : 0.005)) : null, cuffF: F = cuff ? both(0.005, both(0.005, cuff, before(end, d)), before(armAt(F, s.t - s.cuff!), [-d[0], -d[1], -d[2]])) : () => 1;
  const yoke = join(0.03, grow(F.shoulder, e * 0.55), both(0.01, sack(F, e, o.loose, o.hem, top), before([0, o.hem, 0], [0, -1, 0])));
  const cut = before([0, top, 0], [0, 1, 0.35]);
  let f = join(0.028, yoke, sleeve);
  f = both(0.006, f, cut);
  if (cuff) f = join(0.006, f, cuffF);
  let rib: F = cuffF;
  if (o.rib) { const [rx, rz, cz] = levelAt(F.B.trunk, Math.max(o.hem, F.B.trunk[1][0])), w = both(0.006, loft([[o.hem - 0.012, rx + e + 0.001, rz + e + 0.001, cz], [o.hem + 0.03, rx + e + 0.005, rz + e + 0.005, cz], [o.hem + 0.062, rx + e - 0.002, rz + e - 0.002, cz]], 0.012), before([0, o.hem - 0.012, 0], [0, -1, 0])); f = join(0.008, f, w); rib = either(cuffF, w); }
  return { f: sym(f), sleeve: sym(sleeve), rib: sym(rib) };
}
const upper = (F: Fig, lo: number): Pick<Part, 'lo' | 'hi'> => ({ lo: [-F.wr[0] - 0.09, lo, -0.17], hi: [F.wr[0] + 0.09, F.hb[1] + 0.03, F.wr[2] + 0.09] });
/** le bas du vêtement, vu de dessous, reste sombre comme un intérieur */
const inside = (F: Fig, hem: number): Layer => [(x, y, z) => { const q = F.trunk(Math.abs(x), hem + 0.02, z); return Math.max(y - hem - 0.0015, q + 0.0); }, 0x4a4568];
const collar = (F: Fig, r: number, up: number, wide = 1.0): F => { const y = F.H.neck_01[1] + up, z = F.H.neck_01[2] + 0.006; return ring([0, y, z], F.B.neck * 1.22 * wide, F.B.neck * 1.22 * wide, r, -0.35); };
/** col de chemise : deux pointes rabattues */
const flaps = (F: Fig, y: number, s = 1): F => { const n = F.B.neck, c = F.H.neck_01; return sym(join(0.008, both(0.004, ring([0, y + 0.004, c[2] + 0.005], n * 1.25, n * 1.25, 0.013, -0.35), before([0, 0, c[2] + n * 1.75], [0, 0, 1])), join(0.006, cap([n * 0.62, y - 0.012, c[2] + n * 1.22], [n * 0.95 * s, y - 0.05 * s, c[2] + n * 1.62], 0.013, 0.006), cap([n * 1.0, y - 0.004, c[2] + n * 0.72], [n * 0.95 * s, y - 0.05 * s, c[2] + n * 1.62], 0.012, 0.006)))); };
const dots = (F: Fig, ys: number[], e: number, r = 0.007): F => { const f = ys.map((y) => { const [, rz, cz] = levelAt(F.B.trunk, y); return ell([0, y, cz + rz + e], [r, r, r * 0.55]); }); return either(...f); };

function tops(F: Fig): Record<string, Part> {
  const f = F.g === 'femme', nk = F.H.neck_01[1], hemY = F.B.trunk[1][0] - 0.005, armD = sym(F.arm()), trunkD = sym(F.trunk), onTrunk: F = (x, y, z) => trunkD(x, y, z) - armD(x, y, z) - 0.012, T = armT(F), up = upper(F, hemY - 0.08);
  const tri = (v: number, step: number) => Math.abs((((v % step) + step) % step) / step - 0.5) * 4 - 1;
  const round = (x: number, z: number) => Math.atan2(x, z) * 0.125; // longueur autour du buste
  const heart = (cy: number, s: number): F => (x, y) => { const X = Math.abs(x) / s, Y = (y - cy) / s; return (Math.hypot(X - 0.42, Y - 0.3) - 0.5 < 0 ? Math.hypot(X - 0.42, Y - 0.3) - 0.5 : Math.min(Math.hypot(X - 0.42, Y - 0.3) - 0.5, Math.max((X * 1.02 + -(Y + 0.86)) * 0.7, Y - 0.32))) * s; };
  const out: Record<string, Part> = {};
  { // pull en laine
    const s = shirt(F, { ease: 0.022, loose: 0.75, hem: hemY, sleeve: { e: 0.013, t: 1.93, flare: 0.007, cuff: 0.17 }, rib: true, neck: 0.012 }), c = collar(F, 0.017, 0.006), g = join(0.006, s.f, c), y = nk - 0.19;
    const knit: F = (x, yy, z) => g(x, yy, z);
    const zig: F = (x, yy, z) => Math.abs(yy - y - 0.011 * tri(round(x, z), 0.05)) - 0.0068;
    const line = (at: number, h: number): F => both2(band(at - h, at + h), onTrunk), sl = (a: number, b: number): F => (x, yy, z) => Math.max((a - T(x, yy, z)) * 0.23, (T(x, yy, z) - b) * 0.23, -onTrunk(x, yy, z) * 0 + (T(x, yy, z) < 0.25 ? 1 : -1));
    out.pull = { f: knit, hem: hemY - 0.01, ...up, cell: 0.0075, tris: 5200, base: f ? PINK : GREEN, layers: [[sl(0.42, 0.78), W], [sl(0.52, 0.6), f ? BLUE : RED], [sl(0.62, 0.68), f ? GOLD : GOLD], [line(y, 0.036), W], [both2(zig, onTrunk), f ? BLUE : RED], [line(y + 0.03, 0.0052), f ? GOLD : GREEN], [line(y - 0.03, 0.0052), f ? GOLD : GREEN], [flat(s.rib), W], [both2(band(0, hemY + 0.056), onTrunk), W], [flat(c, 0.003), W], inside(F, hemY - 0.012)] };
  }
  { // chemise rayée
    const s = shirt(F, { ease: 0.014, loose: 0.55, hem: hemY - 0.012, sleeve: { e: 0.012, t: f ? 1.28 : 1.22, flare: 0.006, cuff: 0.13 }, neck: 0.004 }), c = flaps(F, nk + 0.008), b = dots(F, [0, 1, 2, 3].map((i) => nk - 0.09 - i * 0.078), 0.0155), bump = every(0.034, 0.44, 0.0), ink = f ? BLUE : RED;
    const ang = (x: number, y: number, z: number) => { const t = Math.min(1.9, Math.max(0, T(x, y, z))), q = armAt(F, t), d = V(...armDir(F, t)).normalize(), u = V(Math.abs(x) - q[0], y - q[1], z - q[2]), a = V(0, 0, 1).cross(d).normalize(), b2 = d.clone().cross(a); return Math.atan2(u.dot(a), u.dot(b2)); };
    const stripes: F = (x, y, z) => { if (onTrunk(x, y, z) < 0) { return bump(Math.abs(round(x, z)) + 0.017); } return (Math.abs(((ang(x, y, z) / (Math.PI * 2)) * 8 + 80.5) % 1 - 0.5) - 0.22) * 0.035; };
    const placket: F = (x, _y, z) => Math.max(Math.abs(x) - 0.0125, -z);
    out.chemise = { hem: hemY - 0.012, f: join(0.004, s.f, c, b), ...up, cell: 0.0062, tris: 8000, base: W, layers: [[stripes, ink], [placket, W], [flat(s.rib, 0.001), f ? SKY : W], [flat(c), W], [flat(b), f ? PINK : INK], inside(F, hemY - 0.012)] };
  }
  const third = f ? 'tee' : 'polo', s = shirt(F, { ease: f ? 0.013 : 0.015, loose: 0.6, hem: hemY - 0.004, sleeve: { e: 0.016, t: f ? 0.5 : 0.6, flare: 0.007, cuff: 0.1 }, neck: f ? -0.012 : 0.004 });
  if (f) { // tee-shirt à cœur
    const c = collar(F, 0.0085, -0.012, 1.18);
    out[third] = { hem: hemY - 0.004, f: join(0.004, s.f, c), ...up, cell: 0.0075, tris: 4200, base: GOLD, layers: [[both2(heart(nk - 0.185, 0.05), front), PINK], [flat(s.rib, 0.001), W], [flat(c), W], inside(F, hemY - 0.004)] };
  } else { // polo
    const c = flaps(F, nk + 0.008, 0.92), b = dots(F, [nk - 0.07, nk - 0.105], 0.0165, 0.006), y = nk - 0.2;
    out[third] = { hem: hemY - 0.004, f: join(0.004, s.f, c, b), ...up, cell: 0.0075, tris: 4600, base: BLUE, layers: [[both2(band(y - 0.022, y + 0.022), onTrunk), W], [both2(band(y - 0.008, y + 0.008), onTrunk), GOLD], [(x, yy, z) => Math.max(Math.abs(x) - 0.014, -z, nk - 0.128 - yy), W], [flat(s.rib, 0.001), W], [flat(c), W], [flat(b), BLUE], inside(F, hemY - 0.004)] };
  }
  return out;
}
function shorts(F: Fig): Record<string, Part> {
  const f = F.g === 'femme', L = F.B.trunk, waist = L[2][0] + 0.03;
  const make = (t: number, e: number, flare: number, cuff: number) => {
    const end = mix(F.hip, F.kn, t), d = sub(F.kn, F.hip), n = V(...d).normalize(), r = F.B.leg[0] + (F.B.leg[1] - F.B.leg[0]) * Math.min(1, t) + e + flare, c0: P3 = [end[0] - n.x * cuff, end[1] - n.y * cuff, end[2] - n.z * cuff];
    const legF = both(0.005, cap(F.hip, off(end, n.x * 0.05, n.y * 0.05, n.z * 0.05), F.B.leg[0] + e, r), before(end, d)), hem = both(0.005, both(0.005, cap(c0, off(end, n.x * 0.05, n.y * 0.05, n.z * 0.05), r + 0.003, r + 0.005), before(end, d)), before(c0, [-d[0], -d[1], -d[2]]));
    const seat = loft(L.slice(0, 3).map(([y, rx, rz, cz], i) => [y - (i ? 0 : 0.02), rx + e * 0.8, rz + e * 0.8, cz] as Level).concat([[waist, levelAt(L, waist)[0] + 0.009, levelAt(L, waist)[1] + 0.009, levelAt(L, waist)[2]]]), 0.02);
    return { f: join(0.018, seat, legF), hem, end, r, n };
  };
  const lo: P3 = [-0.27, F.kn[1] - 0.05, -0.16], hi: P3 = [0.27, waist + 0.03, 0.19], out: Record<string, Part> = {};
  const seam = (x0: number): F => (x, _y, z) => Math.max(Math.abs(Math.abs(x) - x0) - 0.0016, -Math.abs(z));
  const pocket = (y: number): F => (x, yy, z) => Math.max(Math.abs(Math.hypot(Math.abs(x) - 0.13, yy - y) - 0.05) - 0.0022, -z, yy - y, 0.05 - Math.abs(x) * 1);
  const jean = (id: string, t: number, base: number, cuffC: number, line: number, e = 0.012) => { const s = make(t, e, 0.012, f ? 0.026 : 0.034), y = L[2][0]; out[id] = { f: sym(join(0.004, s.f, s.hem)), lo, hi, cell: 0.0075, tris: 2600, base, layers: [[pocket(y), line], [both2((x) => Math.abs(x) - 0.0018, (_x, yy, z) => Math.max(-z, 0.0)), line], [seam(0.4), line], [flat(sym(s.hem), 0.001), cuffC]] }; };
  if (f) { jean('jean', 0.44, 0x86bdff, 0xe4f0ff, 0x4f8fe8); jean('marine', 0.46, 0x22307e, 0x3a4db0, GOLD); }
  else jean('jean', 0.84, 0x4f8cec, 0xdceaff, 0x2c5fc0, 0.014);
  { // bermuda, chino : pli marqué et ceinture
    const id = f ? 'bermuda' : 'chino', s = make(f ? 0.8 : 0.74, f ? 0.016 : 0.014, f ? 0.018 : 0.012, 0.012), a = F.hip, b = F.kn, crease: F = (x, y, z) => { const t = (a[1] - y) / (a[1] - b[1]), cx = a[0] + (b[0] - a[0]) * t; return Math.max(Math.abs(Math.abs(x) - cx) - 0.0016, -z); };
    out[id] = { f: sym(s.f), lo, hi, cell: 0.0075, tris: 2400, base: f ? 0xb79bff : 0xffc68f, layers: [[crease, f ? 0x9573f0 : 0xe89e5c], [pocket(L[2][0]), f ? 0x9573f0 : 0xe89e5c], [flat(sym(s.hem), 0.0), f ? 0xd6c7ff : 0xffdcb8]] };
  }
  if (!f) { // cargo : grandes poches sur les côtés
    const s = make(0.93, 0.018, 0.014, 0.03), m = mix(F.hip, F.kn, 0.6), q = box([m[0] + s.r - 0.004, m[1], m[2]], [0.02, 0.062, 0.05], 0.012), flapF = box([m[0] + s.r + 0.001, m[1] + 0.045, m[2]], [0.021, 0.02, 0.054], 0.01), but = ell([m[0] + s.r + 0.022, m[1] + 0.036, m[2]], [0.005, 0.007, 0.007]);
    out.cargo = { f: sym(join(0.004, s.f, s.hem, q, flapF, but)), lo: [-0.29, lo[1], lo[2]], hi: [0.29, hi[1], hi[2]], cell: 0.0072, tris: 3400, base: 0x4fa883, layers: [[flat(sym(q)), 0x419570], [flat(sym(flapF)), 0x2f8360], [flat(sym(but)), GOLD], [pocket(L[2][0]), 0x2f8360], [flat(sym(s.hem), 0.001), 0x2f8360]] };
  }
  return out;
}
/** Pieds : tout se dessine autour de la cheville et de l'avant du pied. */
function shoes(F: Fig): Record<string, Part> {
  const f = F.g === 'femme', k = f ? 1 : 1.13, a = F.an, b = F.ba, heel: P3 = [a[0], 0, a[2] - 0.026 * k], toe: P3 = [b[0] - 0.003, 0, b[2] + 0.036 * k], calfR = (y: number) => { const t = Math.min(1, Math.max(0, (F.calf[1] - y) / (F.calf[1] - a[1]))); return F.B.leg[3] + (F.B.leg[4] - F.B.leg[3]) * t; }, at = (y: number): P3 => mix(a, F.kn, (y - a[1]) / (F.kn[1] - a[1]));
  const out: Record<string, Part> = {};
  /** semelle : plan arrondi, de lo à hi */
  const sole = (lo: number, hi: number, r0: number, r1: number, round = 0.006): F => { const c = cap(heel, toe, r0, r1); return (x, y, z) => { const d = c(x, 0, z), q = Math.abs(y - (lo + hi) / 2) - (hi - lo) / 2, u = Math.max(d + round, 0), v = Math.max(q + round, 0); return Math.hypot(u, v) + Math.min(Math.max(d, q) + round, 0) - round; }; };
  const over = before([0, 0, 0], [0, -1, 0]);
  const tube = (y0: number, y1: number, e: number, e1 = e): F => both(0.005, cap(at(y0), at(y1 + 0.05), calfR(y0) + e, calfR(y1) + e1), before(at(y1), [0, 1, 0]));
  const upperF = (high: number, puff: number): F => both(0.004, join(0.035, ell([toe[0], 0.018, toe[2] - 0.012], [0.041 * k + puff, 0.036 * k + puff, 0.054 * k + puff]), cap([a[0], 0.03, heel[2] + 0.004], [b[0], 0.02, b[2] - 0.02], 0.037 * k + puff, 0.036 * k + puff), tube(0.02, high, 0.012)), over);
  const socks = (y1: number, e = 0.005): F => tube(0.05, y1, e, e + 0.001);
  const instep = (t: number, lift = 0): P3 => [a[0] + (b[0] - a[0]) * t, 0.092 * (1 - t) + 0.05 * k * t + lift, a[2] + 0.03 * k + (b[2] - 0.0 - a[2] - 0.03 * k) * t];
  const hi: P3 = [0.29, 0.34, 0.27], lo: P3 = [0.07, -0.05, -0.1];
  { // baskets
    const u = upperF(0.088, 0.004), s = sole(-0.026, 0.012, 0.044 * k, 0.046 * k, 0.009), l = either(...[0.12, 0.36, 0.6].map((t) => { const p = instep(t, -0.004); return cap(off(p, -0.02, -0.003, 0), off(p, 0.02, -0.003, 0), 0.0058); })), t = ell([a[0], 0.09, a[2] + 0.034 * k], [0.022, 0.03, 0.013]), so = socks(f ? 0.165 : 0.185);
    const tip: F = (_x, y, z) => Math.max(toe[2] - 0.004 - z, y - 0.045), back: F = (_x, y, z) => Math.max(z - heel[2] - 0.004, 0.02 - y), c = f ? PINK : BLUE;
    out.baskets = { f: join(0.004, u, s, l, t, so), lo, hi, cell: 0.0052, tris: 2700, base: W, layers: [[flat(u, 0.002), W], [both2(flat(u, 0.002), back), c], [both2(flat(u, 0.002), (x, y, z) => (Math.abs(z - a[2] - 0.052 * k - (y - 0.04) * 0.6) - 0.009)), f ? GOLD : RED], [flat(t, 0.002), c], [both2(flat(u, 0.002), tip), f ? 0xffd7e6 : 0xcfdcff], [flat(l), f ? SKY : W], [flat(s), W], [both2(flat(s), band(-0.04, -0.017)), c], [both2(flat(so), band(0.1, 0.4)), W], [both2(flat(so), band(f ? 0.138 : 0.15, f ? 0.148 : 0.163)), c]] };
  }
  { // bottines
    const h2 = f ? 0.19 : 0.17, u = upperF(h2, 0.005), s = f ? join(0.004, sole(-0.018, 0.006, 0.041 * k, 0.045 * k), both(0.004, cap([heel[0], -0.03, heel[2] + 0.004], [heel[0], 0, heel[2] + 0.004], 0.034), before([0, -0.018, 0], [0, -1, 0]))) : sole(-0.024, 0.01, 0.043 * k, 0.046 * k), r = both(0.004, tube(h2 - 0.022, h2 + 0.012, 0.017), before([0, h2 - 0.022, 0], [0, -1, 0])), so = socks(h2 + 0.045), side = (x: number, y: number, z: number) => Math.max(Math.abs(z - a[2] - 0.004) - 0.013 - (y - 0.05) * 0.06, 0.045 - y, y - h2 + 0.03), c = f ? RED : 0x8a4b2c;
    out.bottines = { f: join(0.004, u, s, r, so), lo, hi, cell: 0.0054, tris: 2300, base: W, layers: [[flat(u, 0.002), c], [both2(flat(u, 0.002), side), f ? 0x8e1f2a : INK], [flat(r), f ? W : GOLD], [flat(s), f ? 0x4b1a24 : INK], [both2(flat(so), band(h2 + 0.014, 0.5)), f ? W : 0xcfdcff]] };
  }
  if (f) { // babies à bride
    const u0 = upperF(0.052, 0.002), hole = ell([a[0] + 0.001, 0.07, a[2] + 0.05], [0.033, 0.035, 0.062]), u = minus(0.004, both(0.004, u0, before([0, 0.056, 0], [0, 1, 0])), hole), s = sole(-0.024, 0.008, 0.041, 0.044), st = instep(0.2, -0.012), strap = cap(off(st, -0.028, -0.012, 0), off(st, 0.028, -0.012, 0), 0.0105), arc = join(0.006, strap, cap(off(st, -0.028, -0.012, 0), off(st, 0.028, -0.012, 0.0), 0.0105)), but = ell(off(st, 0.036, -0.014, 0.003), [0.006, 0.008, 0.008]), so = join(0.02, socks(0.135, 0.009), join(0.02, cap([a[0], 0.034, a[2]], [b[0], 0.024, b[2]], 0.038, 0.033))), frill = join(0.003, ...Array.from({ length: 12 }, (_, i) => { const q = at(0.133), w = (i / 12) * Math.PI * 2, r = calfR(0.133) + 0.007; return ell([q[0] + Math.cos(w) * r, 0.132, q[2] + Math.sin(w) * r], [0.0125, 0.0095, 0.0125]); }));
    out.babies = { f: join(0.004, u, s, arc, but, both(0.004, so, over), frill), lo, hi, cell: 0.0052, tris: 2700, base: W, layers: [[flat(u), BLUE], [flat(arc), BLUE], [flat(s), 0x0a2694], [flat(but), GOLD], [flat(frill, 0.001), 0xffd7e6]] };
  } else { // chaussures de cuir
    const u = upperF(0.072, 0.001), s = sole(-0.024, 0.006, 0.041 * k, 0.043 * k), l = either(...[0.22, 0.42].map((t) => { const p = instep(t, -0.006); return cap(off(p, -0.013, 0, 0), off(p, 0.013, 0, 0), 0.0042); })), so = socks(0.175);
    out.cuir = { f: join(0.004, u, s, l, so), lo, hi, cell: 0.0052, tris: 2300, base: W, layers: [[flat(u, 0.002), 0xb5652f], [both2(flat(u, 0.002), (_x, _y, z) => toe[2] - 0.012 - z), 0x8f4a1f], [flat(l), W], [flat(s), INK], [both2(flat(so), band(0.078, 0.4)), RED], [both2(flat(so), (x, y) => Math.max(0.078 - y, every(0.02, 0.4)(y))), W]] };
  }
  for (const p of Object.values(out)) { const h = p.f; p.f = sym(h); p.lo = [-hi[0], p.lo[1], p.lo[2]]; p.layers = p.layers.map(([g, c]) => [sym(g), c]); }
  return out;
}
/** Combinaison grand froid : matelassée, col de fourrure, gants et bottes, d'une seule pièce. */
function suit(F: Fig): Part {
  const f = F.g === 'femme', nk = F.H.neck_01[1], T = armT(F), puff = (v: number, step: number) => Math.abs(Math.sin((v / step) * Math.PI)) ** 0.6;
  const s = sack(F, 0.03, 0.8, F.B.trunk[0][0] - 0.01, nk + 0.004), L1 = Math.hypot(...sub(F.el, F.sh)), L2 = Math.hypot(...sub(F.wr, F.el));
  const len = (x: number, y: number, z: number) => { const t = T(x, y, z); return t < 1 ? t * L1 : L1 + (t - 1) * L2; };
  const sl0 = join(0.02, F.arm(0.021), grow(F.shoulder, 0.022)), arms: F = (x, y, z) => sl0(x, y, z) - 0.008 * puff(len(x, y, z), 0.068) + 0.004, body: F = (x, y, z) => s(x, y, z) - 0.009 * puff(y - 0.02, 0.072) + 0.004;
  const lg = F.leg(0.022), legs: F = (x, y, z) => lg(x, y, z) - 0.008 * puff(y - 0.02, 0.072) + 0.004;
  const gl = join(0.01, grow(F.hand, 0.0062), both(0.004, cap(mix(F.el, F.wr, 0.78), mix(F.el, F.wr, 1.02), 0.05, 0.036), before(mix(F.el, F.wr, 0.78), sub(F.el, F.wr)))), a = F.an, b = F.ba, k = f ? 1 : 1.13, top = 0.29;
  const boot = join(0.03, cap([a[0], 0.045, a[2] - 0.006], [b[0], 0.038, b[2] + 0.034], 0.05 * k, 0.05 * k), both(0.006, cap(a, mix(a, F.kn, 0.62), 0.05 * k, 0.07 * k), before([0, top, 0], [0, 1, 0]))), bootF = both(0.006, boot, before([0, -0.012, 0], [0, -1, 0])), c = cap([a[0], 0, a[2] - 0.022], [b[0], 0, b[2] + 0.044], 0.052 * k, 0.054 * k), soleF: F = (x, y, z) => { const d = c(x, 0, z), q = Math.abs(y + 0.012) - 0.018; return Math.max(d, q); };
  const bump = (seed: number): F => (x, y, z) => 0.0035 * Math.sin(x * 190 + seed) * Math.sin(y * 210) * Math.sin(z * 180 + seed), fur = (g: F, q: number): F => (x, y, z) => g(x, y, z) - bump(q)(x, y, z);
  const ankle = mix(a, F.kn, (top - a[1]) / (F.kn[1] - a[1])), trim = fur(ring([ankle[0], top, ankle[2]], F.B.leg[3] + 0.018, F.B.leg[3] + 0.018, 0.021), 1), neckF = fur(ring([0, nk + 0.014, F.H.neck_01[2] + 0.004], F.B.neck * 1.9, F.B.neck * 1.75, 0.034, -0.4), 2);
  const hood = minus(0.01, ell([0, nk - 0.01, -0.085], [0.105, 0.075, 0.05]), ell([0, nk + 0.055, -0.07], [0.08, 0.06, 0.05])), zip: F = (x, _y, z) => Math.max(Math.abs(x) - 0.007, -z), belt = (y: number): F => band(y - 0.014, y + 0.014), wy = F.B.trunk[3][0] - 0.02;
  const g = sym(join(0.008, join(0.02, join(0.03, body, arms), legs), gl, join(0.006, bootF, soleF), trim, hood, neckF)), armR2: F = (x, y, z) => (sym(F.trunk)(x, y, z) < sym(F.arm())(x, y, z) ? 1 : -1), base = f ? BLUE : RED;
  const yoke: F = (x, y, z) => (armR2(x, y, z) > 0 ? nk - 0.135 - y : (T(x, y, z) - 0.32) * 0.23);
  return { f: g, lo: [-F.wr[0] - 0.16, -0.05, -0.2], hi: [F.wr[0] + 0.16, nk + 0.1, F.wr[2] + 0.2], cell: 0.0082, tris: 13000, base, layers: [[yoke, W], [(x, y, z) => Math.max(armR2(x, y, z), Math.abs(T(x, y, z) - 1.42) * 0.25 - 0.018), GOLD], [both2(zip, band(F.B.trunk[0][0], nk)), GOLD], [both2(belt(wy), (x, y, z) => -armR2(x, y, z)), f ? PINK : INK], [flat(sym(hood)), f ? PINK : BLUE], [flat(sym(gl)), f ? PINK : INK], [flat(sym(bootF)), f ? PINK : BLUE], [flat(sym(soleF), 0.003), W], [flat(sym(trim), 0.002), W], [flat(sym(neckF), 0.002), W]] };
}

/* ----------------------------------------------------------------- cheveux */
function hairs(F: Fig): Record<string, Part> {
  const [RX, RY, RZ] = F.B.skull, C: P3 = F.h(0, 0.11, 0.004), R = (RX + RZ) / 2;
  /** point à la distance s du sommet du crâne, vers l'azimut az (0 : devant) ; sous l'équateur, tout tombe droit */
  const fall = (az: number, s: number, out: number): P3 => { const t = Math.min(s / R, Math.PI / 2), d = Math.max(0, s - (R * Math.PI) / 2); return [C[0] + Math.sin(az) * Math.sin(t) * (RX + out), C[1] + Math.cos(t) * (RY + out) - d, C[2] + Math.cos(az) * Math.sin(t) * (RZ + out)]; };
  const D = Math.PI / 180;
  /** mèche : naît en s0, s'arrête en s1, tourne de tw ; r : grosseur */
  const lock = (az: number, s0: number, s1: number, r: number, o: { tw?: number; out?: number; end?: number; tip?: number; thin?: number } = {}): F => { const n = 7, p: P3[] = [], w: number[] = []; for (let i = 0; i <= n; i++) { const u = i / n; p.push(fall((az + (o.tw ?? 0) * u * u) * D, s0 + (s1 - s0) * u, (o.out ?? 0.004) + (o.end ?? 0) * u * u)); w.push(Math.max(o.tip ?? 0.0035, r * (0.62 + 0.75 * u) * Math.pow(1 - Math.pow(u, 2.6), 0.75))); } return chain(p, w); };
  /** calotte ; le visage reste dégagé */
  const shell = (e: number, line = 0.052, low = -0.02) => { const c = ell(C, [RX + e, RY + e, RZ + e]), face = join(0.03, ell(F.h(0, 0.02, 0.13), [0.1, 0.13 + line - 0.052, 0.112]), ell(F.h(0, -0.03, 0.08), [0.13, 0.085, 0.09])); return both(0.01, minus(0.012, c, face), before(F.h(0, low, 0), [0, -1, 0])); };
  const halo = (y: number, w: number, n: number, amp = 0.007): F => (x, yy, z) => { const a = Math.atan2(x, z - C[2]), t = Math.abs((((a * n) / Math.PI) % 2 + 2) % 2 - 1); return Math.max(Math.abs(yy - C[1] - y - amp * (t * 2 - 1)) - w * (0.55 + 0.45 * t), -(z - C[2] + 0.03)); };
  const box3 = (lo: P3, hi: P3): Pick<Part, 'lo' | 'hi'> => ({ lo: F.h(...lo), hi: F.h(...hi) }), headOnly = (): [string, number][] => [['head', 1]], out: Record<string, Part> = {}, rnd = (i: number) => { const q = Math.sin(i * 127.1 + 3.7) * 43758.5453; return q - Math.floor(q); };
  /** boucles serrées, posées régulièrement sur une boule */
  const curls = (c: P3, r: P3, n: number, s: number, keep: (p: P3) => boolean): F => { const l: F[] = [ell(c, r)]; for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996, q = Math.sqrt(1 - y * y), p: P3 = [c[0] + Math.cos(a) * q * r[0], c[1] + y * r[1], c[2] + Math.sin(a) * q * r[2]]; if (keep(p)) l.push(ell(p, [s, s, s])); } return join(0.009, ...l); };
  const clear = (f: F, y = 0.02, h = 0.142): F => minus(0.012, f, join(0.03, ell(F.h(0, y, 0.15), [0.104, h, 0.125]), ell(F.h(0, -0.045, 0.06), [0.125, 0.085, 0.11])));
  if (F.g === 'femme') {
    const puffC = F.h(0, 0.137, -0.018), puff = clear(curls(puffC, [0.153, 0.142, 0.143], 190, 0.019, (p) => p[1] > F.hb[1] - 0.02)), bandF: F = (x, y, z) => { const e = ell(C, [RX + 0.045, RY + 0.043, RZ + 0.045])(x, y, z), t = (y - C[1]) * 0.6 - (z - C[2] - 0.052) * 0.8; return Math.max(e, Math.abs(t) - 0.0125, F.hb[1] + 0.03 - y); };
    out.afro = { f: both(0.01, puff, before(F.h(0, -0.045, 0), [0, -1, 0])), ...box3([-0.2, -0.09, -0.21], [0.2, 0.33, 0.18]), cell: 0.0066, tris: 5200, base: 0x4a2a22, layers: [[bandF, PINK]] };
    const bob: F[] = [shell(0.014)]; // carré
    for (let i = 0; i < 17; i++) { const az = 62 + (i * 236) / 16; bob.push(lock(az, 0.03, 0.352 - 0.014 * Math.cos((az - 180) * D) + rnd(i) * 0.008, 0.031, { out: 0.006, end: -0.004, tip: 0.012, tw: az < 180 ? -7 : 7 })); }
    for (const [az, s1, tw] of [[-47, 0.215, -8], [-31, 0.2, -5], [-15, 0.196, -3], [1, 0.194, 2], [17, 0.197, 3], [33, 0.2, 5], [48, 0.216, 8]]) bob.push(lock(az, 0.02, s1, 0.0255, { out: 0.007, end: 0.012, tw, tip: 0.004 }));
    out.carre = { f: join(0.0045, ...bob), ...box3([-0.19, -0.15, -0.19], [0.19, 0.28, 0.19]), cell: 0.0058, tris: 6200, base: 0x9a4526, layers: [[halo(0.066, 0.0085, 9), 0xe98a55]] };
    const tail: F[] = [shell(0.012, 0.056)], root = F.h(0, 0.205, -0.118); // queue de cheval, haute et fournie
    for (let i = 0; i < 13; i++) { const az = 58 + (i * 244) / 12; tail.push(chain([fall(az * D, 0.27 - 0.05 * Math.abs(Math.cos(az * D / 2)), 0.004), fall((az + (180 - az) * 0.35) * D, 0.19, 0.012), root], [0.013, 0.021, 0.014])); }
    for (const [az, s1, tw, r] of [[-58, 0.31, -6, 0.017], [-40, 0.222, -12, 0.024], [-22, 0.2, -10, 0.025], [-4, 0.192, -8, 0.025], [14, 0.194, 10, 0.025], [32, 0.208, 14, 0.025], [57, 0.31, 6, 0.017]]) tail.push(lock(az, 0.02, s1, r, { out: 0.006, end: 0.012, tw, tip: 0.0035 }));
    const T: P3[] = [root, F.h(0, 0.225, -0.175), F.h(0, 0.17, -0.232), F.h(0, 0.06, -0.252), F.h(0, -0.06, -0.24), F.h(0, -0.155, -0.205)];
    for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI * 2, q = i === 8 ? 0 : 0.021, dx = Math.cos(a) * q, dz = Math.sin(a) * q * 0.8; tail.push(chain(T.map((p, k) => off(p, dx * [0.3, 1, 1.5, 1.6, 1.4, 0.7][k], (i % 3) * 0.012 * (k > 3 ? 1 : 0), dz * [0.3, 1, 1.4, 1.5, 1.2, 0.7][k])), [0.013, 0.024, 0.029, 0.029, 0.021, 0.0035])); }
    const tie = ring([0, 0, 0], 0.024, 0.024, 0.0125), tieF: F = (x, y, z) => { const p = V(x - root[0], y - root[1] - 0.008, z - root[2] + 0.018).applyAxisAngle(V(1, 0, 0), 0.95); return tie(p.x, p.y, p.z); };
    const along = (x: number, y: number, z: number) => { let best = 1e3, u = 0; for (let i = 0; i < T.length - 1; i++) { const d = V(...sub(T[i + 1], T[i])), t = THREE.MathUtils.clamp(V(x, y, z).sub(V(...T[i])).dot(d) / d.lengthSq(), 0, 1), e = V(...mix(T[i], T[i + 1], t)).distanceTo(V(x, y, z)); if (e < best) { best = e; u = i + t; } } return z < root[2] - 0.012 ? u : 0; };
    out.queue = { f: join(0.004, ...tail, tieF), ...box3([-0.17, -0.2, -0.31], [0.17, 0.3, 0.19]), cell: 0.006, tris: 7000, base: 0x33235c, layers: [[halo(0.062, 0.0085, 9), 0x7d5fd0], [(x, y, z) => Math.max(Math.abs(along(x, y, z) - 2.1 - 0.12 * Math.sin(x * 260)) * 0.11 - 0.011, root[2] - 0.05 < z ? 1 : -1), 0x7d5fd0], [flat(tieF), PINK]],
      skin: (x, y, z) => { const u = along(x, y, z), a = smooth(u, 0.35, 1.2), b = smooth(u, 1.7, 2.7), c = smooth(u, 3, 4.2); return ([['head', 1 - a], ['tail_1', a * (1 - b)], ['tail_2', a * b * (1 - c)], ['tail_3', a * b * c]] as [string, number][]).filter(([, w]) => w > 1e-4); } };
    F.H.tail_1 = T[1]; F.H.tail_2 = T[2]; F.H.tail_3 = T[3];
  } else {
    const puff = clear(curls(F.h(0, 0.137, -0.008), [0.132, 0.128, 0.131], 170, 0.0165, (p) => p[1] > F.hb[1] + 0.06), 0.015, 0.142), fade = shell(0.005, 0.052, 0.004);
    out.afro = { f: join(0.008, both(0.014, puff, before(F.h(0, 0.058, 0), [0, -1, 0])), fade), ...box3([-0.18, -0.06, -0.18], [0.18, 0.31, 0.18]), cell: 0.0064, tris: 4800, base: 0x2b1d2e, layers: [] };
    const sp: F[] = [shell(0.01, 0.056, 0.0)]; // court, en épis
    const spike = (az: number, el: number, l: number, r: number, bend: number) => { const d = V(Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), Math.cos(az * D) * Math.cos(el * D)), p0 = V(C[0] + d.x * RX, C[1] + d.y * RY, C[2] + d.z * RZ), dir = d.clone().multiplyScalar(0.75).add(V(0.12 * bend, 0.42, 0.24)).normalize(), p1 = p0.clone().addScaledVector(dir, l * 0.55), p2 = p1.clone().addScaledVector(dir.clone().add(V(0.35 * bend, -0.12, 0.3)).normalize(), l * 0.5); return chain([p0.toArray() as unknown as P3, p1.toArray() as unknown as P3, p2.toArray() as unknown as P3], [r, r * 0.78, 0.003]); };
    for (let ringI = 0; ringI < 4; ringI++) { const n = [14, 12, 8, 3][ringI], el = [14, 36, 58, 82][ringI]; for (let i = 0; i < n; i++) { const az = (i / n) * 360 + ringI * 17; if (ringI === 0 && Math.abs(((az + 180) % 360) - 180) < 62) continue; sp.push(spike(az, el + rnd(i + ringI * 20) * 8, 0.052 + 0.016 * rnd(i + 50 * ringI) + ringI * 0.004, 0.032 - ringI * 0.001, i % 2 ? 1 : -1)); } }
    for (const [az, s1, tw] of [[-44, 0.186, -10], [-24, 0.172, 14], [-4, 0.166, 16], [17, 0.17, 18], [40, 0.188, 12]]) sp.push(lock(az, 0.05, s1, 0.024, { out: 0.012, end: 0.013, tw }));
    out.court = { f: join(0.0045, ...sp), ...box3([-0.2, -0.05, -0.2], [0.2, 0.34, 0.21]), cell: 0.0058, tris: 5400, base: 0x5a3321, layers: [[halo(0.07, 0.008, 8), 0xa7683f]] };
    const m: F[] = [shell(0.014, 0.052, -0.03)]; // mèches longues, raie de côté
    for (let i = 0; i < 15; i++) { const az = 60 + (i * 240) / 14; m.push(lock(az, 0.02 + rnd(i) * 0.02, 0.25 + 0.05 * rnd(i + 9) + 0.02 * Math.abs(Math.cos(az * D)), 0.029, { out: 0.008, end: 0.014, tip: 0.0035, tw: (i % 2 ? 1 : -1) * 9 })); }
    for (let i = 0; i < 9; i++) m.push(lock(75 + i * 24, 0.0, 0.16 + 0.03 * rnd(i + 30), 0.029, { out: 0.018, end: 0.02, tw: i % 2 ? 12 : -12 }));
    for (const [az, s1, tw, r] of [[-56, 0.262, -6, 0.02], [-38, 0.226, -14, 0.0245], [-18, 0.208, -20, 0.0265], [4, 0.2, -24, 0.0265], [24, 0.196, 12, 0.0255], [42, 0.224, 12, 0.0235], [57, 0.262, 6, 0.019]]) m.push(lock(az, 0.015, s1, r, { out: 0.013, end: 0.012, tw }));
    out.meches = { f: join(0.0045, ...m), ...box3([-0.2, -0.13, -0.21], [0.2, 0.3, 0.2]), cell: 0.0058, tris: 6200, base: 0xe0a03c, layers: [[halo(0.07, 0.0085, 8), 0xffdf95]] };
  }
  for (const p of Object.values(out)) p.skin ??= headOnly;
  return out;
}

/* ------------------------------------------------------------------ visage */
/** Le visage se dessine de face, en millimètres : 200 de large, 170 de haut, y vers le bas ; 4 expressions. */
const FACE = { w: 0.2, h: 0.17, x: 0, y: 0.05 };
const IRIS: Record<string, [string, string, string]> = { ebene: ['#4a1f0c', '#b8601c', '#ffc65c'], miel: ['#0c4a34', '#1f9a68', '#9df0b8'], ivoire: ['#10207a', '#2f66f0', '#9fe0ff'] };
function faceArt(g: Gender, skin: string): string {
  const f = g === 'femme', [d, m, l] = IRIS[skin], line = '#231631', brow = f ? '#3a2230' : '#2a1a24', lip = skin === 'ebene' ? '#5a1a26' : '#b03a50', X = f ? 47 : 46, Y = f ? 78 : 77, E = f ? 1.22 : 1.18;
  const eye = (s: number, k: number) => { // s : 1 à droite de l'image ; k : ouverture
    const w = f ? 21.5 : 20, h = (f ? 25 : 20.5) * k, top = -h, bot = h * 0.82, shape = `M ${-w * 0.92} ${top * 0.18} C ${-w * 0.86} ${top * 0.95} ${-w * 0.3} ${top * 1.12} ${w * 0.18} ${top * 1.06} C ${w * 0.78} ${top * 0.98} ${w * 1.04} ${top * 0.45} ${w} ${bot * 0.05} C ${w * 0.92} ${bot * 0.75} ${w * 0.45} ${bot * 1.04} 0 ${bot * 1.02} C ${-w * 0.5} ${bot} ${-w * 0.86} ${bot * 0.62} ${-w * 0.92} ${top * 0.18} Z`;
    const id = `${g}${s > 0 ? 'a' : 'b'}${Math.round(k * 10)}`, rx = f ? 14.2 : 12.4, ry = f ? 20.5 : 17;
    return `<g transform="translate(${100 + s * X} ${Y}) scale(${s * E} ${E})"><clipPath id="${id}"><path d="${shape}"/></clipPath><path d="${shape}" fill="#fff"/><g clip-path="url(#${id})"><ellipse cx="-1" cy="1" rx="${rx}" ry="${ry}" fill="${d}"/><ellipse cx="-1" cy="3" rx="${rx - 1.6}" ry="${ry - 2.6}" fill="url(#iris)"/><ellipse cx="-1" cy="0" rx="${rx * 0.46}" ry="${ry * 0.5}" fill="${d}"/><path d="M ${-rx * 0.72 - 1} ${ry * 0.5} Q -1 ${ry * 1.05} ${rx * 0.72 - 1} ${ry * 0.5} Q -1 ${ry * 0.72} ${-rx * 0.72 - 1} ${ry * 0.5}" fill="${l}" opacity=".9"/><rect x="-30" y="${top * 1.2}" width="60" height="${h * 0.55}" fill="#5b5fb0" opacity=".28"/></g>
      <path d="M ${-w * 0.98} ${top * 0.12} C ${-w * 0.9} ${top * 1.02} ${-w * 0.3} ${top * 1.2} ${w * 0.18} ${top * 1.14} C ${w * 0.8} ${top * 1.06} ${w * 1.1} ${top * 0.55} ${w * 1.2} ${top * (f ? 0.32 : 0.12)} C ${w * 1.08} ${top * 0.3} ${w * 1.02} ${top * 0.3} ${w * 0.97} ${top * 0.2} C ${w * 0.8} ${top * 0.8} ${w * 0.5} ${top * 0.86} ${w * 0.12} ${top * 0.9} C ${-w * 0.35} ${top * 0.92} ${-w * 0.72} ${top * 0.72} ${-w * 0.98} ${top * 0.12} Z" fill="${line}" stroke="${line}" stroke-width="1.1" stroke-linejoin="round"/>
      ${f ? `<path d="M ${w * 0.92} ${top * 0.55} q 6 -2 8.6 -6.4 M ${w * 1.04} ${top * 0.34} q 5.4 -.4 8.4 -3.6" fill="none" stroke="${line}" stroke-width="2.1" stroke-linecap="round"/>` : ''}
      <path d="M ${w * 0.25} ${bot * 1.05} Q ${w * 0.72} ${bot * 0.98} ${w * 0.95} ${bot * 0.42}" fill="none" stroke="${line}" stroke-width="1.2" stroke-linecap="round" opacity=".75"/>
      ${k > 0.8 ? `<path d="M ${-w * 0.62} ${top * 1.22} Q ${w * 0.15} ${top * 1.52} ${w * 0.95} ${top * 1.02}" fill="none" stroke="${line}" stroke-width="1" stroke-linecap="round" opacity=".45"/>` : ''}</g>
      ${k > 0.8 ? `<circle cx="${100 + s * X - 6.4}" cy="${Y - ry * 0.52}" r="6.2" fill="#fff"/><circle cx="${100 + s * X + 6.6}" cy="${Y + ry * 0.42}" r="3" fill="#fff" opacity=".95"/>` : `<circle cx="${100 + s * X - 4}" cy="${Y - 1}" r="3" fill="#fff"/>`}`;
  };
  const shut = (s: number, up: boolean) => { const w = 23; return `<g transform="translate(${100 + s * X} ${Y + (up ? 2 : 7)}) scale(${s} 1)"><path d="${up ? `M ${-w} 6 Q 0 -13 ${w} 6` : `M ${-w} -2 Q 0 10 ${w} -3`}" fill="none" stroke="${line}" stroke-width="${f ? 3.6 : 3.2}" stroke-linecap="round"/>${f ? `<path d="M ${w - 1} ${up ? 4 : -2} l 6 ${up ? 1 : 2} M ${w - 5} ${up ? 0 : 2} l 5.4 ${up ? -2.6 : 4}" stroke="${line}" stroke-width="2" stroke-linecap="round"/>` : ''}</g>`; };
  const brows = (up: number) => [1, -1].map((s) => `<g transform="translate(${100 + s * X} ${(f ? 33 : 40) - up}) scale(${s} 1)"><path d="${f ? 'M -17 4.4 Q -2 -5.4 18 1.4 Q 1 -1.4 -16 7 Z' : 'M -18 3.4 Q 2 -6.4 19 2 Q 3 .8 -17 9 Z'}" fill="${brow}" stroke="${brow}" stroke-width="1.6" stroke-linejoin="round"/></g>`).join('');
  const base = `<defs><linearGradient id="iris" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${d}"/><stop offset=".5" stop-color="${m}"/><stop offset="1" stop-color="${l}"/></linearGradient><radialGradient id="joue"><stop offset="0" stop-color="${skin === 'ebene' ? '#ff4a5e' : '#ff5c86'}" stop-opacity=".42"/><stop offset="1" stop-color="#ff5c86" stop-opacity="0"/></radialGradient></defs>`;
  const cheeks = `<ellipse cx="42" cy="108" rx="17" ry="10" fill="url(#joue)"/><ellipse cx="158" cy="108" rx="17" ry="10" fill="url(#joue)"/>`;
  const mouth = (open: boolean) => open ? `<path d="M 87.5 124.5 Q 100 128 112.5 124.5 Q 111 139 100 139 Q 89 139 87.5 124.5 Z" fill="#8c1f36" stroke="${line}" stroke-width="1.7" stroke-linejoin="round"/><path d="M 92.5 135 Q 100 130.4 107.5 135 Q 104.6 138.4 100 138.4 Q 95.4 138.4 92.5 135 Z" fill="#ff7d92"/><path d="M 89.6 126 Q 100 129 110.4 126 L 109.8 128.6 Q 100 131 90.2 128.6 Z" fill="#fff"/>` : `<path d="M 89 126.5 Q 94 131.6 100 130.6 Q 106 131.6 111 126.5" fill="none" stroke="${f ? lip : line}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M 96 136.4 Q 100 137.8 104 136.4" fill="none" stroke="${lip}" stroke-width="1.5" stroke-linecap="round" opacity=".5"/>`;
  const frames = [eye(1, 1) + eye(-1, 1) + brows(0) + mouth(false), eye(1, 0.45) + eye(-1, 0.45) + brows(-1.5) + mouth(false), shut(1, false) + shut(-1, false) + brows(-2.5) + mouth(false), shut(1, true) + shut(-1, true) + brows(2) + mouth(true)];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1536" height="1306" viewBox="0 0 400 340">${base}${frames.map((s, i) => `<svg x="${(i % 2) * 200}" y="${i >> 1 ? 170 : 0}" width="200" height="170" viewBox="0 0 200 170">${cheeks}${s}</svg>`).join('')}</svg>`;
}
/** Nappe posée sur le devant du visage : elle porte les yeux, la bouche et les joues. */
function mask(F: Fig): Shape {
  const nx = 34, ny = 30, s: Shape = { p: [], n: [], c: [], j: [], w: [], i: [], uv: [] }, ok: boolean[] = [], [ox, oy, oz] = F.h(0, 0, 0), f = F.head;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const x = ox + (i / nx - 0.5) * FACE.w, y = oy + FACE.y + (0.5 - j / ny) * FACE.h; let z = oz + 0.2, hit = false;
    for (let q = 0; q < 60 && z > oz + 0.02; q++) { const d = f(x, y, z); if (d < 0.0002) { hit = true; break; } z -= Math.min(d, 0.03); }
    const e = 0.0015, n = V(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize();
    ok.push(hit); s.p.push(x + n.x * 0.0009, y + n.y * 0.0009, z + n.z * 0.0009 + 0.0004); s.n.push(...n.toArray()); s.uv!.push((i / nx) * 0.5, (j / ny) * 0.5);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; if ([a, b, c, d].every((q) => ok[q])) s.i.push(a, c, b, b, c, d); }
  return s;
}

/* ------------------------------------------------- squelette et animations */
const rest = await io.read(`${CLIPS}variations/base.glb`);
const restJoints = rest.getRoot().listSkins()[0].listJoints();
const names = restJoints.map((j) => j.getName());
const world = (() => {
  const q = new Map<string, THREE.Quaternion>(), p = new Map<string, THREE.Vector3>(), local = new Map<string, THREE.Quaternion>();
  const walk = (n: GNode, m: THREE.Matrix4) => {
    const l = new THREE.Matrix4().compose(V().fromArray(n.getTranslation()), new THREE.Quaternion().fromArray(n.getRotation()), V().fromArray(n.getScale())), w = m.clone().multiply(l), Q = new THREE.Quaternion(), P = V();
    w.decompose(P, Q, V()); q.set(n.getName(), Q); p.set(n.getName(), P); local.set(n.getName(), new THREE.Quaternion().fromArray(n.getRotation()));
    n.listChildren().forEach((k) => walk(k, w));
  };
  const top = restJoints.find((j) => j.getName() === 'root')!, up = top.getParentNode();
  walk(top, up ? new THREE.Matrix4().fromArray(up.getWorldMatrix()) : new THREE.Matrix4());
  return { q, p, local, base: up ? new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().fromArray(up.getWorldMatrix())) : new THREE.Quaternion() };
})();
/** Os suivant, qui donne la direction de chaque segment. */
const NEXT: Record<string, string> = { thigh: 'calf', calf: 'foot', upperarm: 'lowerarm', lowerarm: 'hand', index_01: 'index_02', index_02: 'index_03', middle_01: 'middle_02', middle_02: 'middle_03', ring_01: 'ring_02', ring_02: 'ring_03', pinky_01: 'pinky_02', pinky_02: 'pinky_03', thumb_01: 'thumb_02', thumb_02: 'thumb_03' };
/** Rotation qui amène chaque os de la pose de MakeHuman (bras baissés) à celle des animations (bras en croix). */
function swings(h: (n: string) => THREE.Vector3) {
  const S = new Map<string, THREE.Quaternion>(), w = (n: string) => world.p.get(n)!;
  const frame = (x: THREE.Vector3, hint: THREE.Vector3) => { const a = x.clone().normalize(), c = a.clone().cross(hint).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, c.clone().cross(a), c)); };
  for (const b of Object.keys(SK.parents)) {
    const m = /^(.*)_([lr])$/.exec(b), base = m?.[1] ?? b, s = m?.[2];
    let q = new THREE.Quaternion();
    if (base === 'hand') q = frame(w(`middle_01_${s}`).clone().sub(w(b)), w(`index_01_${s}`).clone().sub(w(`pinky_01_${s}`))).multiply(frame(h(`middle_01_${s}`).clone().sub(h(b)), h(`index_01_${s}`).clone().sub(h(`pinky_01_${s}`))).invert());
    else if (base === 'foot') { const f = (d: THREE.Vector3) => d.setY(0).normalize(); q.setFromUnitVectors(f(h(`ball_${s}`).clone().sub(h(b))), f(w(`ball_${s}`).clone().sub(w(b)))); }
    else if (NEXT[base]) q.setFromUnitVectors(h(`${NEXT[base]}_${s}`).clone().sub(h(b)).normalize(), w(`${NEXT[base]}_${s}`).clone().sub(w(b)).normalize());
    S.set(b, q);
  }
  for (const s of ['l', 'r']) { S.set(`ball_${s}`, S.get(`foot_${s}`)!.clone()); for (const f of ['index', 'middle', 'ring', 'pinky', 'thumb']) S.set(`${f}_03_${s}`, S.get(`${f}_02_${s}`)!.clone()); }
  return S;
}

/* --------------------------------------------------------- construction */
const HAIR_BONES: Record<string, string> = { tail_1: 'head', tail_2: 'tail_1', tail_3: 'tail_2' };
/** Retouches des pas : x, écart des pieds ; z, longueur ; up, hauteur du bassin (m) ; ahead, genoux et pointes ramenés vers l'avant. */
const STEP: Record<string, { x: number; z: number; up: number; ahead?: number }> = { idle: { x: 0.74, z: 0.9, up: 0.03, ahead: 0.65 }, walk: { x: 0.75, z: 1.15, up: -0.008 } };
async function build(g: Gender) {
  console.log(`== ${g}`);
  const F = figure(g), H3 = (n: string) => V(...F.H[n]);
  const ids = { hair: HAIRS[g].map((o) => o.id), top: TOPS[g].map((o) => o.id), shorts: SHORTS[g].map((o) => o.id), shoes: SHOES[g].map((o) => o.id) } as Record<string, string[]>;
  const parts: Record<string, Record<string, Part>> = { hair: hairs(F), top: tops(F), shorts: shorts(F), shoes: shoes(F), suit: { froid: suit(F) } };
  const bind = (s: Shape, skin: Part['skin'] = F.skin) => { for (let v = 0; v < count(s); v++) { const w = skin(s.p[v * 3], s.p[v * 3 + 1], s.p[v * 3 + 2]), t = w.reduce((a, [, x]) => a + x, 0); for (let q = 0; q < 4; q++) { s.j.push(w[q] ? used.indexOf(w[q][0]) : 0); s.w.push(w[q] ? w[q][1] / t : 0); } } return s; };
  const used = [...Object.keys(SK.parents).filter((b) => b !== 'Root' && !b.startsWith('eye')), ...Object.keys(HAIR_BONES).filter((b) => F.H[b])];
  const parentOf = (b: string) => HAIR_BONES[b] ?? SK.parents[b]!;

  // corps : maille large, plus fine pour la tête et les mains
  const wrist = before(mix(F.el, F.wr, 0.82), sub(F.wr, F.el)), nk = F.hb[1] - 0.06, skinF = join(0.008, F.all, sym(F.hand));
  const main = net(F.all, [-0.62, -0.01, -0.15], [0.62, nk + 0.05, 0.36], 0.008, (x, y, z) => y < nk && (y < 0.56 || Math.abs(x) < 0.21 || wrist(Math.abs(x), y, z) < 0));
  const face = net(F.all, F.h(-0.14, -0.1, -0.14), F.h(0.14, 0.25, 0.16), 0.0052, (_x, y) => y >= nk - 0.005);
  const w0 = mix(F.el, F.wr, 0.72), hs = [1, -1].map((s) => net(skinF, [Math.min(s * (w0[0] - 0.05), s * (F.wr[0] + 0.13)), F.wr[1] - 0.16, F.wr[2] - 0.08], [Math.max(s * (w0[0] - 0.05), s * (F.wr[0] + 0.13)), w0[1] + 0.06, F.wr[2] + 0.2], 0.0036, (x, y, z) => wrist(Math.abs(x), y, z) >= -0.004));
  const body: Shape = { p: [], n: [], c: [], j: [], w: [], i: [] };
  for (const [s, n] of [[main, 5200], [face, 5200], [hs[0], 1500], [hs[1], 1500]] as const) add(body, light(paint(s, 0xffffff, []), n, 0.0009));
  bind(body);
  // ce qu'un vêtement recouvre
  const hidden = (s: Shape, list: [F, string][], deep: number) => { s.hide = Array.from({ length: count(s) }, (_, v) => list.reduce((m, [f, k]) => (f(s.p[v * 3], s.p[v * 3 + 1], s.p[v * 3 + 2]) < -deep ? m | (1 << HIDE_ORDER.indexOf(k as never)) : m), 0)); };
  hidden(body, [...['top', 'shorts', 'shoes'].flatMap((k) => ids[k].map((id, i) => [parts[k][id].f, `${k}:${i}`] as [F, string])), [parts.suit.froid.f, 'suit:0']], 0.005);
  /* tête plus grosse, posée sur le même menton ; normales du visage adoucies : une ombre nette, sans facettes */
  const BIG = 1.15, hub = F.h(0, -0.035, 0), ball = F.h(0, 0.06, -0.02), headed = ['head', ...Object.keys(HAIR_BONES)].map((b) => used.indexOf(b));
  const bigger = (s: Shape, soft: boolean) => {
    for (let v = 0; v < count(s); v++) {
      let w = 0; for (let q = 0; q < 4; q++) if (headed.includes(s.j[v * 4 + q])) w += s.w[v * 4 + q];
      if (w <= 0) continue;
      const p = V().fromArray(s.p, v * 3);
      if (soft) V().fromArray(s.n, v * 3).lerp(p.clone().sub(V(...ball)).multiply(V(1, 0.75, 1)).normalize(), 0.72 * w).normalize().toArray(s.n, v * 3);
      p.sub(V(...hub)).multiplyScalar(1 + (BIG - 1) * w).add(V(...hub)).toArray(s.p, v * 3);
    }
    return s;
  };
  bigger(body, true);
  for (const b of Object.keys(HAIR_BONES)) if (F.H[b]) F.H[b] = F.H[b].map((x, i) => hub[i] + (x - hub[i]) * BIG) as unknown as P3;
  /* un haut passe toujours par-dessus la ceinture du short */
  const belts = either(...Object.values(parts.shorts).map((p) => p.f)), waist = F.B.trunk[2][0] + 0.01;
  for (const p of Object.values(parts.top)) { const t = p.f, hem = p.hem!; p.f = join(0.012, t, both(0.004, both(0.01, (x, y, z) => belts(x, y, z) - 0.0065, before([0, waist, 0], [0, 1, 0])), before([0, hem, 0], [0, -1, 0]))); }
  const made: [string, Shape][] = [['corps', body]];
  let soles: number[] = [];
  for (const [k, list] of [...Object.entries(ids), ['suit', ['froid']]] as [string, string[]][]) for (const id of list) {
    const p = parts[k][id]; if (!p) throw new Error(`${k}:${id} n'est pas dessiné`);
    const s = bind(light(paint(net(p.f, p.lo, p.hi, p.cell), p.base, p.layers), p.tris), p.skin);
    if (k === 'hair') bigger(s, false);
    if (k === 'shorts') hidden(s, ids.top.map((t, i) => [parts.top[t].f, `top:${i}`]), 0.004);
    if (k === 'shoes' || k === 'suit') { let y = 9; for (let v = 0; v < count(s); v++) y = Math.min(y, s.p[v * 3 + 1]); soles.push(+(-y).toFixed(4)); }
    made.push([`${k}:${id}`, s]);
  }
  const faceS = bigger(bind(mask(F), () => [['head', 1]]), true);
  made.push(['visage', faceS]);
  for (const s of SKINS) { const im = await sharp(Buffer.from(faceArt(g, s.id))).webp({ quality: 88, alphaQuality: 92 }).toBuffer(); writeFileSync(`${OUT}${g}-visage-${s.id}.webp`, im); }

  /* document */
  const doc = new Document(), buf = doc.createBuffer();
  const acc = (a: Float32Array | Uint8Array | Uint16Array | Uint32Array, t: 'VEC2' | 'VEC3' | 'VEC4' | 'SCALAR' | 'MAT4') => doc.createAccessor().setArray(a as never).setType(t).setBuffer(buf);
  const S = swings(H3), O = new Map<string, THREE.Quaternion>(), nodes = new Map<string, GNode>();
  const root = doc.createNode('root'); nodes.set('Root', root); O.set('Root', new THREE.Quaternion());
  for (const b of used) {
    const parent = parentOf(b), hair = b in HAIR_BONES;
    O.set(b, hair ? O.get('head')!.clone() : S.get(b)!.clone().invert().multiply(world.q.get(b)!));
    const inv = O.get(parent)!.clone().invert(), hp = parent === 'Root' ? V() : H3(parent);
    const n = doc.createNode(b).setTranslation(H3(b).sub(hp).applyQuaternion(inv).toArray()).setRotation(inv.clone().multiply(O.get(b)!).toArray() as never);
    nodes.set(b, n); nodes.get(parent)!.addChild(n);
  }
  const ibm = new Float32Array(used.length * 16);
  used.forEach((b, k) => new THREE.Matrix4().compose(H3(b), O.get(b)!, V(1, 1, 1)).invert().toArray(ibm, k * 16));
  const sk = doc.createSkin('avatar').setSkeleton(root).setInverseBindMatrices(acc(ibm, 'MAT4'));
  used.forEach((b) => sk.addJoint(nodes.get(b)!));
  const holder = doc.createNode(g); holder.addChild(root);
  for (const [name, m] of made) {
    const w = new Uint8Array(m.w.length); // poids sur 8 bits, somme exacte
    for (let v = 0; v < count(m); v++) { const q = m.w.slice(v * 4, v * 4 + 4).map((x) => Math.round(x * 255)); q[0] += 255 - q.reduce((a, b) => a + b, 0); w.set(q, v * 4); }
    const pr = doc.createPrimitive().setIndices(acc(Uint16Array.from(m.i), 'SCALAR')).setAttribute('POSITION', acc(Float32Array.from(m.p), 'VEC3')).setAttribute('NORMAL', acc(Float32Array.from(m.n), 'VEC3')).setAttribute('JOINTS_0', acc(Uint8Array.from(m.j), 'VEC4')).setAttribute('WEIGHTS_0', acc(w, 'VEC4').setNormalized(true)).setMaterial(doc.createMaterial(name));
    if (m.uv) pr.setAttribute('TEXCOORD_0', acc(Float32Array.from(m.uv), 'VEC2'));
    else if (name !== 'corps') { const c = new Uint8Array(count(m) * 4).fill(255); for (let v = 0; v < count(m); v++) for (let k = 0; k < 3; k++) c[v * 4 + k] = Math.round(m.c[v * 3 + k] * 255); pr.setAttribute('COLOR_0', acc(c, 'VEC4').setNormalized(true)); }
    if (m.hide) pr.setAttribute('_HIDE', acc(Uint16Array.from(m.hide), 'SCALAR'));
    holder.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(pr)).setSkin(sk));
    console.log(`  ${name.padEnd(16)} ${String(m.i.length / 3).padStart(6)} triangles, ${count(m)} sommets`);
  }
  doc.createScene(g).addChild(holder);

  // animations
  const ratio = F.H.pelvis[1] / world.p.get('pelvis')!.y, native: Record<string, number> = {};
  const FILES: Record<string, [string, boolean?]> = { idle: ['idle-subtle'], walk: ['walk-happy'], run: ['run-female'], sit: ['sitting-idle'], sitdown: ['sitting-enter'], carry: ['walk-carry'], pick: ['pickup-table'], put: ['pickup-table', true], drink: ['consume'], stroke: ['fixing-kneeling'] };
  for (const [name, [file, back]] of Object.entries(FILES)) {
    const a = (await io.read(`${CLIPS}animations/${file}.glb`)).getRoot().listAnimations()[0], tr = new Map<string, { t: Float32Array; v: number[][] }>();
    let end = 0;
    for (const ch of a.listChannels()) { const s = ch.getSampler()!, t = Float32Array.from(s.getInput()!.getArray()!), o = s.getOutput()!; end = Math.max(end, t[t.length - 1]); tr.set(`${ch.getTargetNode()?.getName()}.${ch.getTargetPath()}`, { t, v: Array.from({ length: o.getCount() }, (_, i) => o.getElement(i, [])) }); }
    const quat = (b: string, t: number) => { const k = tr.get(`${b}.rotation`); if (!k) return world.local.get(b)!.clone(); let i = 0; while (i < k.t.length - 2 && k.t[i + 1] <= t) i++; const j = Math.min(i + 1, k.t.length - 1), u = j === i ? 0 : THREE.MathUtils.clamp((t - k.t[i]) / (k.t[j] - k.t[i]), 0, 1); return new THREE.Quaternion().fromArray(k.v[i]).slerp(new THREE.Quaternion().fromArray(k.v[j]), u); };
    const pos = (t: number) => { const k = tr.get('pelvis.translation'); if (!k) return null; let i = 0; while (i < k.t.length - 2 && k.t[i + 1] <= t) i++; const j = Math.min(i + 1, k.t.length - 1), u = j === i ? 0 : THREE.MathUtils.clamp((t - k.t[i]) / (k.t[j] - k.t[i]), 0, 1); return V().fromArray(k.v[i]).lerp(V().fromArray(k.v[j]), u); };
    const nF = Math.max(2, Math.round(end * 30) + 1), times = Float32Array.from({ length: nF }, (_, i) => (i / (nF - 1)) * end), out = doc.createAnimation(name), input = acc(times, 'SCALAR');
    const chan = (b: string, path: 'rotation' | 'translation', data: Float32Array) => { const s = doc.createAnimationSampler().setInput(input).setOutput(acc(data, path === 'rotation' ? 'VEC4' : 'VEC3')).setInterpolation('LINEAR'); out.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(nodes.get(b)!).setTargetPath(path).setSampler(s)); };
    const rootQ = (t: number) => world.base.clone().multiply(quat('root', t));
    const turns = new Map<string, Float32Array>();
    for (const b of used) {
      if (!names.includes(b)) continue;
      const d = new Float32Array(nF * 4); let last: THREE.Quaternion | null = null;
      for (let i = 0; i < nF; i++) { const t = back ? end - times[i] : times[i]; const q = b === 'pelvis' ? rootQ(t).multiply(quat(b, t)) : quat(b, t); if (last && last.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); last = q; q.toArray(d, i * 4); }
      turns.set(b, d);
    }
    const d = new Float32Array(nF * 3), rp = world.p.get('pelvis')!, hp = H3('pelvis');
    for (let i = 0; i < nF; i++) { const p = pos(back ? end - times[i] : times[i]); (p ? p.applyQuaternion(rootQ(0)).sub(rp).multiplyScalar(ratio).add(hp) : hp).toArray(d, i * 3); }
    for (let i = 0; i < nF; i++) d[i * 3 + 1] += STEP[name]?.up ?? 0;
    const spot = (b: string, i: number): THREE.Matrix4 => { const n = nodes.get(b)!, t = turns.get(b), q = t ? new THREE.Quaternion().fromArray(t, i * 4) : new THREE.Quaternion().fromArray(n.getRotation()), m = new THREE.Matrix4().compose(b === 'pelvis' ? V().fromArray(d, i * 3) : V().fromArray(n.getTranslation()), q, V(1, 1, 1)); return b === 'pelvis' ? m : spot(parentOf(b), i).multiply(m); };
    // foulée : pieds rapprochés et pas allongé, les genoux suivent
    const st = STEP[name];
    const place = (i: number, s: string, move: (a: THREE.Vector3) => THREE.Vector3, ahead = 0) => {
      const M = ['thigh', 'calf', 'foot'].map((b) => spot(`${b}_${s}`, i)), [P, K, A] = M.map((m) => V().setFromMatrixPosition(m)), Q = M.map((m) => new THREE.Quaternion().setFromRotationMatrix(m)), a = P.distanceTo(K), b = K.distanceTo(A);
      const T = move(A.clone()), dir = T.clone().sub(P), L = Math.min(dir.length(), (a + b) * 0.996); dir.normalize(); T.copy(P).addScaledVector(dir, L);
      const c = (a * a + L * L - b * b) / (2 * a * L), bend = K.clone().sub(P); bend.addScaledVector(dir, -bend.dot(dir)); if (bend.length() < 0.004) bend.set(0, 0, 1); bend.normalize().lerp(V(0, 0, 1), ahead); bend.addScaledVector(dir, -bend.dot(dir)).normalize();
      const toe = V().setFromMatrixPosition(spot(`ball_${s}`, i)).sub(A); Q[2].premultiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -Math.atan2(toe.x, toe.z) * (ahead)));
      const K2 = P.clone().addScaledVector(dir, a * c).addScaledVector(bend, a * Math.sqrt(Math.max(0, 1 - c * c))), turn = (u: THREE.Vector3, v: THREE.Vector3, q: THREE.Quaternion) => new THREE.Quaternion().setFromUnitVectors(u.normalize(), v.normalize()).multiply(q);
      const q0 = turn(K.clone().sub(P), K2.clone().sub(P), Q[0]), q1 = turn(A.clone().sub(K), T.clone().sub(K2), Q[1]), up = new THREE.Quaternion().setFromRotationMatrix(spot(parentOf(`thigh_${s}`), i));
      up.invert().multiply(q0).toArray(turns.get(`thigh_${s}`)!, i * 4); q0.clone().invert().multiply(q1).toArray(turns.get(`calf_${s}`)!, i * 4); q1.clone().invert().multiply(Q[2]).toArray(turns.get(`foot_${s}`)!, i * 4);
    };
    if (st) for (let i = 0; i < nF; i++) for (const s of ['l', 'r']) place(i, s, (a) => V(a.x * st.x, a.y, hp.z + (a.z - hp.z) * st.z), st.ahead);
    // pied posé : il recule à vitesse constante, exactement celle du corps qui avance ; il ne glisse donc pas
    if (name === 'walk' || name === 'run') {
      const n = nF - 1, dt = end / n, legs = ['l', 'r'].map((s) => {
        const at = Array.from({ length: n }, (_, i) => V().setFromMatrixPosition(spot(`ball_${s}`, i))), floor = Math.min(...at.map((q) => q.y)), on = at.map((q) => q.y < floor + (name === 'run' ? 0.03 : 0.022));
        let from = 0, len = 0; for (let i = 0; i < n; i++) if (on[i] && !on[(i + n - 1) % n]) { let k = 0; while (k < n && on[(i + k) % n]) k++; if (k > len) { len = k; from = i; } }
        const zs = Array.from({ length: len }, (_, k) => at[(from + k) % n].z), m = (len - 1) / 2, mean = zs.reduce((a, b) => a + b, 0) / len, slope = zs.reduce((a, q, k) => a + (k - m) * (q - mean), 0) / zs.reduce((a, _, k) => a + (k - m) ** 2, 0);
        return { s, from, len, zs, m, mean, slope };
      });
      const pace = (legs[0].slope + legs[1].slope) / 2; native[name] = +(-pace / dt).toFixed(3);
      for (const l of legs) {
        const gap = (k: number) => l.mean + (k - l.m) * pace - l.zs[k], a = gap(0), b = gap(l.len - 1);
        for (let k = 0; k < n; k++) { const i = (l.from + k) % n, o = k < l.len ? gap(k) : b + (a - b) * smooth(k, l.len - 1, n); place(i, l.s, (q) => q.setZ(q.z + o)); }
        for (const b2 of ['thigh', 'calf', 'foot']) { const v = turns.get(`${b2}_${l.s}`)!; v.copyWithin(n * 4, 0, 4); }
      }
      console.log(`  ${name} : ${native[name]} m/s, pied posé ${legs.map((l) => (l.len * dt).toFixed(2))} s`);
    }
    for (const [b, v] of turns) chan(b, 'rotation', v);
    chan('pelvis', 'translation', d);
  }
  holder.setExtras({ soles, native });
  await doc.transform(resample(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const glb = await io.writeBinary(doc);
  writeFileSync(`${OUT}${g}.glb`, glb);
  console.log(`  ${g}.glb ${(glb.length / 1024).toFixed(0)} Ko ; semelles ${soles} ; pas ${JSON.stringify(native)}`);
}
for (const g of ['femme', 'homme'] as const) if (!process.env.ONLY || process.env.ONLY === g) await build(g);
