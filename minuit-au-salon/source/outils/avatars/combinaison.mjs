// Combinaison de froid : le corps est lissé, gonflé et matelassé ; gants, bottes et col fourré d'une seule pièce.
import * as THREE from 'three';
import * as G from './geo.mjs';
import { bruit, couture, mel, rvb } from './reperes.mjs';

const BOUDIN = 0.082;
export function combinaison(corps, os, teintes, ktx, sharp) {
  const ou = couture(os), cou = os('Neck').y - 0.012, zCou = os('Neck').z, cheville = os('LeftFoot').y, haut = cheville + 0.17;
  const couvre = (y, z) => y + (z - zCou) * 0.35 < cou;
  let g = G.garder(corps, (_, a, b, c) => [a, b, c].every((v) => couvre(corps.pos[v * 3 + 1], corps.pos[v * 3 + 2])));
  // 1. surface lissée : plus d'anatomie, seulement le volume
  const zone = (v) => { const P = [g.pos[v * 3], g.pos[v * 3 + 1], g.pos[v * 3 + 2]], q = ou(P); return { P, q, pied: !q.bras && P[1] < cheville + 0.03, botte: !q.bras && P[1] < haut }; };
  const info = Array.from({ length: G.nb(g) }, (_, v) => zone(v));
  // part du bras dans l'armature : transition continue entre la manche et le buste
  const part = (v) => { let s = 0; for (let k = 0; k < 4; k++) if (os.bras.has(g.ji[v * 4 + k])) s += g.jw[v * 4 + k]; return s; };
  const pb = Float32Array.from({ length: G.nb(g) }, (_, v) => part(v)), doigts = (v) => { let s = 0; for (let k = 0; k < 4; k++) if (os.main.has(g.ji[v * 4 + k])) s += g.jw[v * 4 + k]; return s; }, pm = Float32Array.from({ length: G.nb(g) }, (_, v) => doigts(v));
  G.lisser(g, 60, 0.6, (v) => THREE.MathUtils.lerp(info[v].pied ? 0.6 : 1, THREE.MathUtils.lerp(0.4, 0.05, pm[v]), pb[v]));
  G.normales(g);
  // 2. gonflage
  const rep = G.representants(g), n = g.nor;
  for (let v = 0; v < G.nb(g); v++) {
    const { q, P, botte, pied } = info[v];
    let d;
    const vague = (s) => Math.pow(Math.abs(Math.sin((s / BOUDIN) * Math.PI)), 0.55);
    const buste = 0.02 + 0.012 * vague(P[1]);
    if (pm[v] > 0.6) d = 0.0055;
    else if (pb[v] > 0.02) { const r = q.fin - q.s; d = r < 0.05 ? 0.013 : 0.014 + 0.011 * vague(q.s); if (r < 0.085 && r >= 0.05) d = 0.012; d = THREE.MathUtils.lerp(buste, d, pb[v]); }
    else if (pied) d = 0.017;
    else if (botte) d = P[1] > haut - 0.035 ? 0.034 : 0.022;
    else { const t = THREE.MathUtils.smoothstep(P[1], haut, haut + 0.05); d = 0.014 + t * (0.006 + 0.012 * vague(q.s)); if (Math.abs(q.s - os('Hips').y - 0.05) < 0.022) d = 0.013; }
    if (rep[v] === v) info[v].d = d;
  }
  const p0 = Float32Array.from(g.pos);
  for (let v = 0; v < G.nb(g); v++) { const d = info[rep[v]].d; for (let k = 0; k < 3; k++) g.pos[v * 3 + k] = p0[v * 3 + k] + n[v * 3 + k] * d; }
  G.ecarter(g, corps, 0.0045);
  // 3. semelle plate
  for (let v = 0; v < G.nb(g); v++) if (info[v].pied && g.pos[v * 3 + 1] < 0.02) g.pos[v * 3 + 1] = -0.018;
  G.normales(g);
  const plein = g;
  g = G.simplifier(g, 6400, 0.006, 0.8);
  // 4. col fourré : anneau autour du cou
  const NB = 34, NT = 9, ring = { pos: [], nor: [], uv: [], ji: [], jw: [], idx: [] };
  const iC = os.indice('Spine2'), iN = os.indice('Neck'), bord = G.bords(plein).filter((e) => plein.pos[e.a * 3 + 1] > cou - 0.12).map((e) => [plein.pos[e.a * 3], plein.pos[e.a * 3 + 1], plein.pos[e.a * 3 + 2]]);
  const cz = (Math.min(...bord.map((b) => b[2])) + Math.max(...bord.map((b) => b[2]))) / 2;
  // région libre de la texture du corps : celle du visage, absente de la combinaison
  const uvT = [0, 1].map((k) => { let s = 0, m = 0; for (let v = 0; v < G.nb(corps); v++) if (corps.pos[v * 3 + 1] > os('Head').y + 0.06) { s += corps.uv[v * 2 + k]; m++; } return s / m; });
  for (let i = 0; i <= NB; i++) for (let j = 0; j <= NT; j++) {
    const a = (i / NB) * 2 * Math.PI, b = (j / NT) * 2 * Math.PI, dir = [Math.sin(a), Math.cos(a)];
    // rayon du bord dans cette direction
    let R = 0.06, y = cou, mieux = -9;
    for (const [bx, by, bz] of bord) { const l = Math.hypot(bx, bz - cz), c = (bx * dir[0] + (bz - cz) * dir[1]) / l; if (c > mieux) { mieux = c; R = l; y = by; } }
    const poil = 0.026 + 0.007 * bruit(i % NB, j % NT, 1), r = R + Math.cos(b) * poil * 1.15, h = y + 0.004 + Math.sin(b) * poil;
    ring.pos.push(dir[0] * r, h, cz + dir[1] * r); ring.nor.push(0, 1, 0);
    ring.uv.push(uvT[0] + (i / NB - 0.5) * 0.12, uvT[1] + (j / NT - 0.5) * 0.06);
    ring.ji.push(iC, iN, 0, 0); ring.jw.push(0.6, 0.4, 0, 0);
    if (i < NB && j < NT) { const q = i * (NT + 1) + j; ring.idx.push(q, q + NT + 1, q + 1, q + 1, q + NT + 1, q + NT + 2); }
  }
  const col = { pos: Float32Array.from(ring.pos), nor: Float32Array.from(ring.nor), uv: Float32Array.from(ring.uv), ji: Uint16Array.from(ring.ji), jw: Float32Array.from(ring.jw), idx: Uint32Array.from(ring.idx) };
  g = G.normales(G.fusionner(g, col));
  // 5. tissu
  const T = 1024, [c1, c2, c3] = teintes.map(rvb), taille = os('Hips').y + 0.05, epaule = os('Spine2').y + 0.085, estCol = (P) => P[1] > cou - 0.035 && Math.hypot(P[0], P[2] - cz) < 0.17 && Math.abs(P[0]) < 0.14;
  const img = G.cuire(g, T, (P, N) => {
    const q = ou(P), f = bruit(Math.round(P[0] * 900), Math.round(P[1] * 900), Math.round(P[2] * 900));
    const vague = (s) => Math.pow(Math.abs(Math.sin((s / BOUDIN) * Math.PI)), 0.55);
    let c = c1, h = 0.4 + f * 0.05;
    if (!q.bras && P[1] < haut) {
      c = P[1] < 0.02 ? [24, 22, 22] : P[1] > haut - 0.035 ? c2 : c3;
      h = P[1] > haut - 0.035 ? f : P[1] > 0.02 && P[1] < 0.034 ? 0 : 0.4 + 0.1 * f;
      if (N[2] > 0.55 && P[1] > 0.06 && P[1] < haut - 0.04 && Math.abs(((P[1] / 0.028) % 1) - 0.5) < 0.16) { c = c2; h = 0.7; }
    } else if (q.main || (q.bras && q.fin - q.s < 0.05)) { c = c3; h = 0.4 + 0.1 * f; if (q.bras && !q.main && q.fin - q.s > 0.036) c = c2; }
    else {
      const s = vague(q.s);
      h = s * 0.9 + 0.12 * f;
      if (!q.bras && Math.abs(P[1] - taille) < 0.02) { c = c3; h = 0.5; if (Math.abs(P[0]) < 0.028 && N[2] > 0.3) { c = [200, 196, 188]; h = 0.8; } }
      else if (P[1] > epaule || (q.bras && q.s < 0.03)) c = c2;
      if (q.bras && q.s > 0.13 && q.s < 0.165) c = c2;
      if (!q.bras && N[2] > 0.25 && P[1] > taille - 0.12 && P[1] < cou && Math.abs(P[0]) < 0.011) { const d = Math.abs(P[0]) < 0.0045; c = d ? [186, 182, 176] : c3; h = d ? 0.3 + 0.5 * (Math.floor(P[1] * 260) % 2) : 0.2; }
      c = c.map((k) => k * (0.72 + 0.3 * s));
    }
    if (estCol(P)) { c = mel([214, 199, 172], [250, 243, 229], f); h = f; }
    return [...c, h];
  });
  const nor = G.relief(img, 2.4), cle = 'combi' + teintes.join() + os('Head').y;
  return { g, couvre: (y, z) => couvre(y + 0.07, z), m: { double: false, rugosite: 0.62, carte: () => ktx(cle, async () => sharp(img.rgb, { raw: { width: T, height: T, channels: 3 } }), { qualite: 215 }), normale: () => ktx(cle + 'n', async () => sharp(nor, { raw: { width: T, height: T, channels: 3 } }), { normale: true }) } };
}
