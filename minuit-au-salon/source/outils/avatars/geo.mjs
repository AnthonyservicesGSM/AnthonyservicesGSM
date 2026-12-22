// Petite boîte à outils géométrique pour fabriquer les avatars (corps, vêtements, combinaison).
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { MeshoptSimplifier } from 'meshoptimizer';

/** pièce : { pos, nor, uv, ji, jw, idx } tableaux plats ; 4 os par sommet */
export const nb = (g) => g.pos.length / 3;
export function depuis(mesh) {
  const a = mesh.geometry.attributes;
  return { pos: Float32Array.from(a.position.array), nor: Float32Array.from(a.normal.array), uv: Float32Array.from(a.uv.array), ji: Uint16Array.from(a.skinIndex.array), jw: Float32Array.from(a.skinWeight.array), idx: Uint32Array.from(mesh.geometry.index.array) };
}
const CLES = { pos: 3, nor: 3, uv: 2, ji: 4, jw: 4 };
/** Garde seulement les triangles choisis et retire les sommets inutiles. */
export function garder(g, choix) {
  const idx = [];
  for (let i = 0; i < g.idx.length; i += 3) if (choix(i / 3, g.idx[i], g.idx[i + 1], g.idx[i + 2])) idx.push(g.idx[i], g.idx[i + 1], g.idx[i + 2]);
  return compacter(g, idx);
}
export function compacter(g, idx) {
  const m = new Int32Array(nb(g)).fill(-1), l = [];
  const out = Uint32Array.from(idx, (v) => (m[v] < 0 ? ((m[v] = l.length), l.push(v), m[v]) : m[v]));
  const r = { ...g, idx: out, origine: l.map((v) => (g.origine ? g.origine[v] : v)) };
  for (const [c, n] of Object.entries(CLES)) {
    r[c] = new g[c].constructor(l.length * n);
    l.forEach((v, i) => { for (let k = 0; k < n; k++) r[c][i * n + k] = g[c][v * n + k]; });
  }
  return r;
}
export function fusionner(...gs) {
  const r = { idx: [] };
  for (const c of Object.keys(CLES)) r[c] = new gs[0][c].constructor(gs.reduce((s, g) => s + g[c].length, 0));
  let d = 0;
  for (const g of gs) {
    for (const [c, n] of Object.entries(CLES)) r[c].set(g[c], d * n);
    for (const i of g.idx) r.idx.push(i + d);
    d += nb(g);
  }
  r.idx = Uint32Array.from(r.idx);
  return r;
}
/** Sommets confondus (coutures de texture) : renvoie le représentant de chacun. */
export function representants(g, pas = 2e4) {
  const m = new Map(), r = new Uint32Array(nb(g));
  for (let i = 0; i < r.length; i++) {
    const k = Math.round(g.pos[i * 3] * pas) + ',' + Math.round(g.pos[i * 3 + 1] * pas) + ',' + Math.round(g.pos[i * 3 + 2] * pas);
    if (!m.has(k)) m.set(k, i);
    r[i] = m.get(k);
  }
  return r;
}
/** Sépare les morceaux qui ne se touchent pas. */
export function morceaux(g) {
  const rep = representants(g), u = Uint32Array.from(rep);
  const f = (x) => { while (u[x] !== x) x = u[x] = u[u[x]]; return x; };
  for (let i = 0; i < g.idx.length; i += 3) { const a = f(rep[g.idx[i]]); u[f(rep[g.idx[i + 1]])] = a; u[f(rep[g.idx[i + 2]])] = a; }
  const m = new Map();
  for (let i = 0; i < g.idx.length; i += 3) {
    const r = f(rep[g.idx[i]]);
    let e = m.get(r);
    if (!e) m.set(r, (e = { tris: [], y0: 9, y1: -9 }));
    e.tris.push(g.idx[i], g.idx[i + 1], g.idx[i + 2]);
    for (let k = 0; k < 3; k++) { const y = g.pos[g.idx[i + k] * 3 + 1]; e.y0 = Math.min(e.y0, y); e.y1 = Math.max(e.y1, y); }
  }
  return [...m.values()].sort((a, b) => b.tris.length - a.tris.length);
}
export function normales(g) {
  const rep = representants(g), n = new Float32Array(g.pos.length), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < g.idx.length; i += 3) {
    const [p, q, r] = [g.idx[i], g.idx[i + 1], g.idx[i + 2]];
    a.fromArray(g.pos, p * 3); b.fromArray(g.pos, q * 3).sub(a); c.fromArray(g.pos, r * 3).sub(a); b.cross(c);
    for (const v of [p, q, r]) { const o = rep[v] * 3; n[o] += b.x; n[o + 1] += b.y; n[o + 2] += b.z; }
  }
  for (let i = 0; i < nb(g); i++) a.fromArray(n, rep[i] * 3).normalize().toArray(g.nor, i * 3);
  return g;
}
/** Les ourlets et les coutures sont conservés, sauf avec « souple ». */
export function simplifier(g, tris, erreur = 0.02, poidsNormale = 0.5, souple = false) {
  if (g.idx.length / 3 <= tris) return g;
  const n = nb(g), at = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) at.set([g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2], g.uv[i * 2], g.uv[i * 2 + 1]], i * 5);
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(g.idx, g.pos, 3, at, 5, [poidsNormale, poidsNormale, poidsNormale, 0.6, 0.6], null, tris * 3, erreur, souple ? ['Permissive'] : ['LockBorder']);
  return compacter(g, idx);
}
export function bvh(g) {
  const b = new THREE.BufferGeometry();
  b.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
  b.setIndex(new THREE.BufferAttribute(Uint32Array.from(g.idx), 1));
  return new MeshBVH(b, { indirect: true }); // garde le numéro des triangles
}
/** Bords ouverts d'une pièce (col, poignets, ourlets) sous forme de segments. */
export function bords(g) {
  const rep = representants(g), m = new Map();
  for (let i = 0; i < g.idx.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = rep[g.idx[i + k]], b = rep[g.idx[i + ((k + 1) % 3)]], c = a < b ? a + '_' + b : b + '_' + a;
    if (a === b) continue;
    m.has(c) ? (m.get(c).n++) : m.set(c, { n: 1, a, b });
  }
  return [...m.values()].filter((e) => e.n === 1);
}
const S = new THREE.Vector3(), D = new THREE.Vector3(), rayon = new THREE.Ray();
/**
 * Sommets de « dessous » cachés par « dessus » : un rayon le long de la normale touche le vêtement
 * et l'ouverture la plus proche (col, manche) est à plus de « marge » mètres, ou le sommet est dans « sur ».
 */
export function couverts(dessous, dessus, { marge = 0.022, loin = 0.07, dedans = 0.02, sur = null } = {}) {
  const arbre = bvh(dessus), bo = bords(dessus).map((e) => new THREE.Line3(new THREE.Vector3().fromArray(dessus.pos, e.a * 3), new THREE.Vector3().fromArray(dessus.pos, e.b * 3)));
  const out = new Uint8Array(nb(dessous)), q = new THREE.Vector3();
  for (let i = 0; i < out.length; i++) {
    D.fromArray(dessous.nor, i * 3).normalize(); S.fromArray(dessous.pos, i * 3).addScaledVector(D, -dedans);
    rayon.origin.copy(S); rayon.direction.copy(D);
    const t = arbre.raycastFirst(rayon, THREE.DoubleSide);
    if (!t || t.distance > loin + dedans) continue;
    if (sur?.has(i)) { out[i] = 1; continue; }
    S.fromArray(dessous.pos, i * 3);
    let d = 9;
    for (const l of bo) { l.closestPointToPoint(S, true, q); d = Math.min(d, q.distanceTo(S)); }
    if (d > marge) out[i] = 1;
  }
  return out;
}
/** Pousse les sommets de « dessus » hors de « dessous » pour qu'aucune couche ne transperce l'autre. */
export function ecarter(dessus, dessous, jeu = 0.005, zone = () => true, max = 0.05) {
  const arbre = bvh(dessous), h = {}, p = new THREE.Vector3(), n = new THREE.Vector3();
  const rep = representants(dessus), dep = new Float32Array(dessus.pos.length);
  const no = normales({ ...dessous, nor: new Float32Array(dessous.pos.length) }).nor;
  for (let i = 0; i < nb(dessus); i++) {
    if (rep[i] !== i) continue;
    p.fromArray(dessus.pos, i * 3);
    if (!zone(p)) continue;
    const c = arbre.closestPointToPoint(p, h, 0, max);
    if (!c) continue;
    const f = c.faceIndex * 3;
    n.set(0, 0, 0);
    for (let k = 0; k < 3; k++) n.x += no[dessous.idx[f + k] * 3], n.y += no[dessous.idx[f + k] * 3 + 1], n.z += no[dessous.idx[f + k] * 3 + 2];
    n.normalize();
    const d = p.clone().sub(c.point).dot(n);
    if (d < jeu) n.multiplyScalar(jeu - d).toArray(dep, i * 3);
  }
  for (let i = 0; i < nb(dessus); i++) for (let k = 0; k < 3; k++) dessus.pos[i * 3 + k] += dep[rep[i] * 3 + k];
  return dessus;
}
/** Lissage de Laplace (positions), bords fixes si demandé. */
export function lisser(g, fois, force = 0.5, poids = () => 1) {
  const rep = representants(g), v = new Map();
  const lier = (a, b) => (v.get(a) ?? v.set(a, new Set()).get(a)).add(b);
  for (let i = 0; i < g.idx.length; i += 3) for (let k = 0; k < 3; k++) { const a = rep[g.idx[i + k]], b = rep[g.idx[i + ((k + 1) % 3)]]; if (a !== b) { lier(a, b); lier(b, a); } }
  const w = new Map([...v.keys()].map((a) => [a, poids(a)]));
  for (let f = 0; f < fois; f++) {
    const n = Float32Array.from(g.pos);
    for (const [a, s] of v) for (let k = 0; k < 3; k++) { let m = 0; for (const b of s) m += g.pos[b * 3 + k]; n[a * 3 + k] += (m / s.size - g.pos[a * 3 + k]) * force * w.get(a); }
    g.pos = n;
  }
  for (let i = 0; i < nb(g); i++) for (let k = 0; k < 3; k++) g.pos[i * 3 + k] = g.pos[rep[i] * 3 + k];
  return g;
}
const melange = (g, a, b, t) => {
  const m = new Map();
  for (const [v, w] of [[a, 1 - t], [b, t]]) for (let k = 0; k < 4; k++) { const p = g.jw[v * 4 + k] * w; if (p > 0) m.set(g.ji[v * 4 + k], (m.get(g.ji[v * 4 + k]) ?? 0) + p); }
  const l = [...m].sort((x, y) => y[1] - x[1]).slice(0, 4), s = l.reduce((x, y) => x + y[1], 0);
  while (l.length < 4) l.push([0, 0]);
  return [l.map((x) => x[0]), l.map((x) => x[1] / s)];
};
/** Coupe tout ce qui est sous « hauteur(x, z) » et ajoute un ourlet replié vers l'intérieur. */
export function couper(g, hauteur, { ourlet = 0.022, epaisseur = 0.006, axe } = {}) {
  const r = { pos: [...g.pos], nor: [...g.nor], uv: [...g.uv], ji: [...g.ji], jw: [...g.jw], idx: [] };
  const d = (i) => r.pos[i * 3 + 1] - hauteur(r.pos[i * 3], r.pos[i * 3 + 2]);
  const vus = new Map(), bord = [];
  const inter = (a, b) => {
    const c = a < b ? a + '_' + b : b + '_' + a;
    if (vus.has(c)) return vus.get(c);
    const t = d(a) / (d(a) - d(b)), n = r.pos.length / 3;
    for (const [k, s] of [['pos', 3], ['nor', 3], ['uv', 2]]) for (let q = 0; q < s; q++) r[k].push(r[k][a * s + q] * (1 - t) + r[k][b * s + q] * t);
    const [ji, jw] = melange(r, a, b, t);
    r.ji.push(...ji); r.jw.push(...jw);
    vus.set(c, n);
    return n;
  };
  for (let i = 0; i < g.idx.length; i += 3) {
    const t = [g.idx[i], g.idx[i + 1], g.idx[i + 2]], s = t.map((v) => d(v) >= 0), n = s.filter(Boolean).length;
    if (n === 3) r.idx.push(...t);
    else if (n) {
      const k = n === 1 ? s.indexOf(true) : s.indexOf(false), [a, b, c] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]];
      const p = inter(a, b), q = inter(a, c);
      if (n === 1) { r.idx.push(a, p, q); bord.push([p, q]); } else { r.idx.push(p, b, c, p, c, q); bord.push([q, p]); }
    }
  }
  const dedans = new Map();
  const replier = (v) => {
    if (dedans.has(v)) return dedans.get(v);
    const n = r.pos.length / 3, [x, y, z] = [0, 1, 2].map((k) => r.pos[v * 3 + k]), a = axe(x, y, z), l = Math.hypot(x - a[0], z - a[1]) || 1, e = epaisseur;
    r.pos.push(x - ((x - a[0]) / l) * e, y + ourlet, z - ((z - a[1]) / l) * e);
    r.nor.push(...[0, 1, 2].map((k) => -r.nor[v * 3 + k])); r.uv.push(r.uv[v * 2], r.uv[v * 2 + 1]);
    for (let k = 0; k < 4; k++) { r.ji.push(r.ji[v * 4 + k]); r.jw.push(r.jw[v * 4 + k]); }
    dedans.set(v, n);
    return n;
  };
  for (const [p, q] of bord) r.idx.push(p, replier(p), q, q, replier(p), replier(q));
  return compacter({ pos: Float32Array.from(r.pos), nor: Float32Array.from(r.nor), uv: Float32Array.from(r.uv), ji: Uint16Array.from(r.ji), jw: Float32Array.from(r.jw) }, r.idx);
}
/** Peint une image en parcourant les triangles dans l'espace de la texture : peindre(position, uv) → [r,v,b] 0-255. */
export function cuire(g, taille, peindre, marge = 6) {
  const out = new Uint8ClampedArray(taille * taille * 3), fait = new Uint8Array(taille * taille), h = new Float32Array(taille * taille);
  for (let i = 0; i < g.idx.length; i += 3) {
    const v = [g.idx[i], g.idx[i + 1], g.idx[i + 2]], u = v.map((a) => [g.uv[a * 2] * taille, g.uv[a * 2 + 1] * taille]);
    const s = (u[1][0] - u[0][0]) * (u[2][1] - u[0][1]) - (u[2][0] - u[0][0]) * (u[1][1] - u[0][1]);
    if (Math.abs(s) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(...u.map((q) => q[0])) - 1)), x1 = Math.min(taille - 1, Math.ceil(Math.max(...u.map((q) => q[0])) + 1));
    const y0 = Math.max(0, Math.floor(Math.min(...u.map((q) => q[1])) - 1)), y1 = Math.min(taille - 1, Math.ceil(Math.max(...u.map((q) => q[1])) + 1));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const b = ((px - u[0][0]) * (u[2][1] - u[0][1]) - (u[2][0] - u[0][0]) * (py - u[0][1])) / s, c = ((u[1][0] - u[0][0]) * (py - u[0][1]) - (px - u[0][0]) * (u[1][1] - u[0][1])) / s, a = 1 - b - c;
      if (a < -0.02 || b < -0.02 || c < -0.02) continue;
      const P = [0, 1, 2].map((k) => a * g.pos[v[0] * 3 + k] + b * g.pos[v[1] * 3 + k] + c * g.pos[v[2] * 3 + k]);
      const N = [0, 1, 2].map((k) => a * g.nor[v[0] * 3 + k] + b * g.nor[v[1] * 3 + k] + c * g.nor[v[2] * 3 + k]);
      const o = y * taille + x, r = peindre(P, N);
      out.set(r.slice(0, 3), o * 3); h[o] = r[3] ?? 0; fait[o] = 1;
    }
  }
  // déborde un peu autour des îlots pour éviter les liserés
  for (let m = 0; m < marge; m++) {
    const a = Uint8Array.from(fait);
    for (let y = 1; y < taille - 1; y++) for (let x = 1; x < taille - 1; x++) {
      const o = y * taille + x;
      if (a[o]) continue;
      for (const q of [o - 1, o + 1, o - taille, o + taille]) if (a[q]) { out.set(out.subarray(q * 3, q * 3 + 3), o * 3); h[o] = h[q]; fait[o] = 1; break; }
    }
  }
  return { rgb: Buffer.from(out.buffer), h, taille };
}
/** Relief → carte de normales (convention OpenGL des glTF ; v vers le bas). */
export function relief({ h, taille }, force) {
  const o = Buffer.alloc(taille * taille * 3), l = (x, y) => h[Math.min(taille - 1, Math.max(0, y)) * taille + Math.min(taille - 1, Math.max(0, x))];
  for (let y = 0; y < taille; y++) for (let x = 0; x < taille; x++) {
    const dx = (l(x + 1, y) - l(x - 1, y)) * force, dy = (l(x, y + 1) - l(x, y - 1)) * force, n = Math.hypot(dx, dy, 1);
    o.set([127.5 - (dx / n) * 127.5, 127.5 + (dy / n) * 127.5, 127.5 + 127.5 / n], (y * taille + x) * 3);
  }
  return o;
}
