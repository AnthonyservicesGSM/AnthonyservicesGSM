import * as THREE from 'three';
import { BAIE, CHEMINEE, CUISINE, MUR, OUVERTURE, PORTE, SALON } from '../noyau/plan';

/** Les surfaces fixes de la maison sont des rectangles : ils reçoivent un éclairage pré-calculé (uv1). */
export type NomMatiere = 'parquet' | 'mur' | 'bois' | 'brique' | 'carrelage' | 'cuisine' | 'pierre';
export interface Rect {
  o: THREE.Vector3; // coin
  u: THREE.Vector3; // côté 1
  v: THREE.Vector3; // côté 2 (normale = u × v)
  m: NomMatiere;
  /** position dans l'atlas de lumière, en pixels */
  px: number;
  py: number;
  pw: number;
  ph: number;
  ombre: number; // assombrissement fixe (intérieur du foyer)
}
export const ATLAS = 1024;
const TUILE: Record<NomMatiere, number> = { parquet: 1.62, mur: 2, bois: 1.1, brique: 1.08, carrelage: 1.3, cuisine: 1, pierre: 1 };

export function construireRects(): Rect[] {
  const R: Rect[] = [];
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const rect = (m: NomMatiere, o: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, ombre = 1) => R.push({ o, u, v, m, px: 0, py: 0, pw: 0, ph: 0, ombre });
  /** Boîte dont on choisit les faces visibles : e(+x) w(-x) h(haut) b(bas) s(+z) n(-z) */
  const boite = (m: NomMatiere, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, faces = 'ewhbsn', ombre = 1) => {
    const X = x1 - x0, Y = y1 - y0, Z = z1 - z0;
    if (faces.includes('e')) rect(m, V(x1, y0, z1), V(0, 0, -Z), V(0, Y, 0), ombre);
    if (faces.includes('w')) rect(m, V(x0, y0, z0), V(0, 0, Z), V(0, Y, 0), ombre);
    if (faces.includes('h')) rect(m, V(x0, y1, z1), V(X, 0, 0), V(0, 0, -Z), ombre);
    if (faces.includes('b')) rect(m, V(x0, y0, z0), V(X, 0, 0), V(0, 0, Z), ombre);
    if (faces.includes('s')) rect(m, V(x0, y0, z1), V(X, 0, 0), V(0, Y, 0), ombre);
    if (faces.includes('n')) rect(m, V(x1, y0, z0), V(-X, 0, 0), V(0, Y, 0), ombre);
  };
  const S = SALON, C = CUISINE, O = OUVERTURE;

  // ---- Sols et plafonds
  rect('parquet', V(S.x0, 0, S.z1), V(12, 0, 0), V(0, 0, -10));
  rect('parquet', V(S.x1, 0, O.z1), V(MUR, 0, 0), V(0, 0, -3));
  rect('carrelage', V(C.x0, 0, C.z1), V(C.x1 - C.x0, 0, 0), V(0, 0, -6));
  rect('mur', V(S.x0, S.h, S.z0), V(12, 0, 0), V(0, 0, 10));
  rect('mur', V(C.x0, C.h, C.z0), V(C.x1 - C.x0, 0, 0), V(0, 0, 6));

  // ---- Murs du salon (faces intérieures)
  rect('mur', V(S.x0, 0, S.z1), V(0, 0, -10), V(0, S.h, 0)); // ouest
  // sud : trou de la porte
  const pg = PORTE.x - PORTE.l / 2, pd = PORTE.x + PORTE.l / 2;
  rect('mur', V(S.x1, 0, S.z1), V(pd - S.x1, 0, 0), V(0, S.h, 0));
  rect('mur', V(pg, 0, S.z1), V(S.x0 - pg, 0, 0), V(0, S.h, 0));
  rect('mur', V(pd, PORTE.h, S.z1), V(-PORTE.l, 0, 0), V(0, S.h - PORTE.h, 0));
  // nord : baie vitrée
  rect('mur', V(S.x0, 0, S.z0), V(BAIE.x0 - S.x0, 0, 0), V(0, S.h, 0));
  rect('mur', V(BAIE.x1, 0, S.z0), V(S.x1 - BAIE.x1, 0, 0), V(0, S.h, 0));
  rect('mur', V(BAIE.x0, BAIE.h, S.z0), V(8, 0, 0), V(0, S.h - BAIE.h, 0));
  boite('mur', BAIE.x0, BAIE.x0 + 0.001, 0, BAIE.h, S.z0 - MUR, S.z0, 'e');
  boite('mur', BAIE.x1 - 0.001, BAIE.x1, 0, BAIE.h, S.z0 - MUR, S.z0, 'w');
  rect('mur', V(BAIE.x0, BAIE.h, S.z0 - MUR), V(8, 0, 0), V(0, 0, MUR));
  // est : passage vers la cuisine
  rect('mur', V(S.x1, 0, S.z0), V(0, 0, O.z0 - S.z0), V(0, S.h, 0));
  rect('mur', V(S.x1, 0, O.z1), V(0, 0, S.z1 - O.z1), V(0, S.h, 0));
  rect('mur', V(S.x1, O.h, O.z0), V(0, 0, 3), V(0, S.h - O.h, 0));

  // ---- Murs de la cuisine
  rect('mur', V(C.x0, 0, O.z0), V(0, 0, C.z0 - O.z0), V(0, C.h, 0));
  rect('mur', V(C.x0, 0, C.z1), V(0, 0, O.z1 - C.z1), V(0, C.h, 0));
  rect('mur', V(C.x0, O.h, O.z1), V(0, 0, -3), V(0, C.h - O.h, 0));
  rect('mur', V(C.x0, 0, C.z0), V(C.x1 - C.x0, 0, 0), V(0, C.h, 0));
  rect('mur', V(C.x1, 0, C.z1), V(C.x0 - C.x1, 0, 0), V(0, C.h, 0));
  rect('mur', V(C.x1, 0, C.z0), V(0, 0, 6), V(0, C.h, 0));
  // encadrement en bois du passage
  boite('bois', S.x1 - 0.03, C.x0 + 0.03, 0, O.h, O.z0, O.z0 + 0.09, 'ewsn');
  boite('bois', S.x1 - 0.03, C.x0 + 0.03, 0, O.h, O.z1 - 0.09, O.z1, 'ewsn');
  boite('bois', S.x1 - 0.03, C.x0 + 0.03, O.h - 0.09, O.h + 0.03, O.z0 + 0.09, O.z1 - 0.09, 'ewbh');

  // ---- Soubassement bois, 1 m de haut, avec cadres en relief
  const lambris = (axe: 'x' | 'z', fixe: number, sens: 1 | -1, a: number, b: number) => {
    const L = b - a, n = Math.max(1, Math.round(L / 0.82)), pas = L / n;
    const p = (y0: number, y1: number, i0: number, i1: number, ep: number, base = 0) => {
      const d0 = fixe + sens * base, d1 = fixe + sens * ep;
      const f0 = Math.min(d0, d1), f1 = Math.max(d0, d1);
      if (axe === 'x') boite('bois', i0, i1, y0, y1, f0, f1, (sens > 0 ? 's' : 'n') + 'hew');
      else boite('bois', f0, f1, y0, y1, i0, i1, (sens > 0 ? 'e' : 'w') + 'hsn');
    };
    p(0, 0.96, a, b, 0.012);
    p(0, 0.13, a, b, 0.036, 0.012);
    p(0.96, 1.0, a, b, 0.055);
    p(0.87, 0.96, a, b, 0.03, 0.012);
    for (let i = 0; i <= n; i++) {
      const c = a + i * pas, l = 0.045;
      p(0.13, 0.87, Math.max(a, c - l), Math.min(b, c + l), 0.03, 0.012);
    }
  };
  lambris('z', S.x0, 1, S.z0, CHEMINEE.z0);
  lambris('z', S.x0, 1, CHEMINEE.z1, S.z1);
  lambris('x', S.z1, -1, S.x0, pg - 0.12);
  lambris('x', S.z1, -1, pd + 0.12, S.x1);
  lambris('x', S.z0, 1, S.x0, BAIE.x0 - 0.02);
  lambris('x', S.z0, 1, BAIE.x1 + 0.02, S.x1);
  lambris('z', S.x1, -1, S.z0, O.z0 - 0.001);
  lambris('z', S.x1, -1, O.z1 + 0.001, S.z1);

  // ---- Trois poutres et corniche
  for (const x of [-3, 0, 3]) boite('bois', x - 0.13, x + 0.13, S.h - 0.3, S.h, S.z0, S.z1, 'ewb');
  const k = 0.1;
  boite('bois', S.x0, S.x0 + k, S.h - k, S.h, S.z0, S.z1, 'eb');
  boite('bois', S.x1 - k, S.x1, S.h - k, S.h, S.z0, S.z1, 'wb');
  boite('bois', S.x0, S.x1, S.h - k, S.h, S.z0, S.z0 + k, 'sb');
  boite('bois', S.x0, S.x1, S.h - k, S.h, S.z1 - k, S.z1, 'nb');

  // ---- Porte d'entrée (fermée) et son encadrement
  boite('bois', pg - 0.12, pg, 0, PORTE.h + 0.12, S.z1 - 0.05, S.z1 + 0.1, 'newh');
  boite('bois', pd, pd + 0.12, 0, PORTE.h + 0.12, S.z1 - 0.05, S.z1 + 0.1, 'newh');
  boite('bois', pg, pd, PORTE.h, PORTE.h + 0.12, S.z1 - 0.05, S.z1 + 0.1, 'nbh');
  boite('cuisine', pg, pd, 0, PORTE.h, S.z1 + 0.04, S.z1 + 0.09, 'n');
  for (const [x0, x1] of [[pg + 0.1, -0.05], [0.05, pd - 0.1]])
    for (const [y0, y1] of [[0.18, 0.85], [1.0, 2.0]]) {
      boite('cuisine', x0, x1, y0, y1, S.z1 + 0.018, S.z1 + 0.04, 'newhb');
      boite('cuisine', x0 + 0.06, x1 - 0.06, y0 + 0.06, y1 - 0.06, S.z1 + 0.006, S.z1 + 0.018, 'newhb');
    }

  // ---- Cheminée : foyer creux, manteau en bois à 1,30 m, conduit en briques
  const H = CHEMINEE, f0 = 0.42, f1 = 1.58, fh = 0.95, fond = H.x0 + 0.12;
  boite('brique', H.x0, H.x1, 0, H.manteau, H.z0, f0, 'ens');
  boite('brique', H.x0, H.x1, 0, H.manteau, f1, H.z1, 'ens');
  boite('brique', H.x0, H.x1, fh, H.manteau, f0, f1, 'eb');
  boite('brique', H.x0, fond, 0, fh, f0, f1, 'e', 0.35);
  boite('brique', H.x0, H.x1, 0, 0.05, f0, f1, 'eh', 0.5);
  boite('pierre', H.x1, H.x1 + 0.32, 0, 0.045, H.z0 - 0.02, H.z1 + 0.02, 'ehns');
  boite('bois', H.x0, H.x1 + 0.1, H.manteau, H.manteau + 0.12, H.z0 - 0.08, H.z1 + 0.08, 'ehbns');
  boite('bois', H.x0, H.x1 + 0.05, H.manteau - 0.07, H.manteau, H.z0 - 0.04, H.z1 + 0.04, 'ebns');
  boite('brique', H.x0, -5.7, H.manteau + 0.12, S.h, 0, 2, 'ens');

  // ---- Cuisine : volumes simples et propres
  const placards = (x0: number, x1: number, z0: number, z1: number, face: 'w' | 's' | 'e', n: number) => {
    const plinthe = 0.08;
    boite('cuisine', x0 + (face === 'w' ? plinthe : 0), x1, 0, 0.1, z0, z1 - (face === 's' ? plinthe : 0), face);
    boite('cuisine', x0, x1, 0.1, 0.88, z0, z1, face + (face === 's' ? 'ew' : 'ns') + 'b');
    const L = face === 's' ? x1 - x0 : z1 - z0, pas = L / n, e = 0.018, j = 0.012;
    for (let i = 0; i < n; i++) {
      const a = (face === 's' ? x0 : z0) + i * pas + j, b = a + pas - 2 * j;
      for (const [y0, y1] of [[0.13, 0.68], [0.7, 0.86]]) {
        if (face === 's') boite('cuisine', a, b, y0, y1, z1, z1 + e, 'sewhb');
        else if (face === 'w') boite('cuisine', x0 - e, x0, y0, y1, a, b, 'wnshb');
        else boite('cuisine', x1, x1 + e, y0, y1, a, b, 'enshb');
      }
    }
  };
  placards(9.4, 10, -1, 0.95, 'w', 3);
  placards(9.4, 10, 1.55, 5, 'w', 6);
  boite('pierre', 9.37, 10, 0.88, 0.92, -1, 0.95, 'whs');
  boite('pierre', 9.37, 10, 0.88, 0.92, 1.55, 5, 'whn');
  placards(6.25, 9.4, -1, -0.4, 's', 5);
  boite('pierre', 6.25, 9.37, 0.88, 0.92, -1, -0.37, 'sh');
  placards(7.55, 7.95, 1.6, 3.2, 'w', 3);
  placards(7.95, 8.35, 1.6, 3.2, 'e', 3);
  boite('pierre', 7.5, 8.4, 0.88, 0.92, 1.55, 3.25, 'ewhns');
  for (const y of [1.5, 1.9]) boite('bois', 9.72, 10, y, y + 0.035, 1.9, 4.6, 'whbns');
  for (const y of [1.5, 1.9]) boite('bois', 6.6, 9.0, y, y + 0.035, -1, -0.74, 'shbew');

  ranger(R);
  return R;
}

/** Range tous les rectangles dans l'atlas de lumière (rangement par étagères, déterministe). */
function ranger(R: Rect[]): void {
  const densite = (r: Rect) => {
    const g = Math.max(r.u.length(), r.v.length()), p = Math.min(r.u.length(), r.v.length());
    return r.m === 'parquet' && g > 5 ? 38 : p < 0.2 ? 14 : g > 2 ? 26 : 24;
  };
  for (const r of R) {
    const d = densite(r);
    r.pw = Math.max(2, Math.ceil(r.u.length() * d));
    r.ph = Math.max(2, Math.ceil(r.v.length() * d));
  }
  const ordre = [...R].sort((a, b) => b.ph - a.ph || b.pw - a.pw);
  let x = 0, y = 0, h = 0;
  for (const r of ordre) {
    if (x + r.pw + 2 > ATLAS) {
      x = 0;
      y += h;
      h = 0;
    }
    r.px = x + 1;
    r.py = y + 1;
    x += r.pw + 2;
    h = Math.max(h, r.ph + 2);
  }
  if (y + h > ATLAS) throw new Error(`Atlas de lumière trop petit : ${y + h}`);
}

export function geometries(R: Rect[]): Map<NomMatiere, THREE.BufferGeometry> {
  const groupes = new Map<NomMatiere, Rect[]>();
  for (const r of R) groupes.set(r.m, [...(groupes.get(r.m) ?? []), r]);
  const sortie = new Map<NomMatiere, THREE.BufferGeometry>();
  for (const [m, l] of groupes) {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], uv1: number[] = [], col: number[] = [], idx: number[] = [];
    l.forEach((r, i) => {
      const n = new THREE.Vector3().crossVectors(r.u, r.v).normalize();
      const lu = r.u.length(), lv = r.v.length(), t = TUILE[m];
      // le fil du bois suit toujours le grand côté ; léger décalage pour éviter les répétitions
      const tourner = m === 'bois' && lu > lv;
      const du = m === 'bois' || m === 'cuisine' ? (i * 0.377) % 1 : 0;
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const p = r.o.clone().addScaledVector(r.u, a).addScaledVector(r.v, b);
        pos.push(p.x, p.y, p.z);
        nor.push(n.x, n.y, n.z);
        const U = (a * lu) / t, W = (b * lv) / t;
        uv.push(tourner ? W + du : U + du, tourner ? U + du : W + du);
        // demi-pixel de marge pour ne jamais lire le voisin
        uv1.push((r.px + 0.5 + a * (r.pw - 1)) / ATLAS, (r.py + 0.5 + b * (r.ph - 1)) / ATLAS);
        col.push(r.ombre, r.ombre, r.ombre);
      }
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    sortie.set(m, g);
  }
  return sortie;
}
