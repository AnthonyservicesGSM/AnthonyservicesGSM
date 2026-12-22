// Parcours de la visite. Repère du plan : x vers la droite de la façade, y vers le fond du restaurant, z vers le haut (mètres).
// t : étape ; p : position ; r : point regardé ; f : angle de champ ; e : exposition ; d : cadrage décalé pour laisser la place au texte ; P : variante pour écran vertical.
const CLES = [
  { t: 0, p: [-.9, -7.9, 1.42], r: [6.3, 0, 2.35], f: 47, e: 2.1, d: [.36, 0], P: { p: [3.5, -9.9, 1.45], r: [6.85, 0, 2.25], f: 63, d: [-.2, .24] } },
  { t: 1, p: [4.7, -5.0, 1.5], r: [7.45, 0, 1.95], f: 47, e: 2.0, d: [.26, 0], P: { p: [6.4, -8.5, 1.5], r: [7.62, 0, 2.0], f: 62, d: [0, .26] } },
  { t: 1.3, p: [5.77, -4.02, 1.517], r: [7.56, .74, 1.87], f: 47.8, e: 1.94, d: [.183, 0], P: { p: [6.85, -7.3, 1.5], r: [7.62, 0, 2.02], f: 63, d: [0, .25] } },   // l'enseigne reste entière le temps de la citation
  { t: 2, p: [7.35, -1.75, 1.55], r: [7.75, 3.6, 1.75], f: 52, e: 1.75, P: { p: [7.5, -2.4, 1.55], r: [7.75, 3.6, 1.8], f: 62 } },
  { t: 3, p: [7.66, .75, 1.58], r: [8.1, 3.9, 1.85], f: 56, e: 1.44, P: { p: [7.66, .55, 1.58], r: [8.0, 3.9, 1.9], f: 66 } },
  { t: 3.5, p: [7.15, 2.0, 1.58], r: [8.05, 4.2, 1.88], f: 62, e: 1.34, d: [.08, 0], P: { p: [7.45, 1.95, 1.6], r: [8.3, 4.3, 1.85], f: 68, d: [0, .14] } },
  { t: 4, p: [5.62, 1.3, 1.55], r: [8.6, 3.85, 1.8], f: 58, e: 1.32, d: [.17, 0], P: { p: [6.05, 1.25, 1.62], r: [8.0, 3.75, 1.78], f: 68, d: [0, .24] } },
  { t: 4.4, p: [5.58, 1.5, 1.55], r: [8.4, 3.95, 1.8], f: 59, e: 1.32, d: [.18, 0], P: { p: [5.95, 1.5, 1.62], r: [7.85, 3.8, 1.74], f: 68, d: [0, .24] } },
  { t: 5, p: [6.2, 2.6, 1.6], r: [2.4, 3.7, 1.5], f: 58, e: 1.32, d: [.1, 0], P: { p: [6.6, 2.55, 1.6], r: [2.4, 3.55, 1.5], f: 68, d: [0, .12] } },
  { t: 5.5, p: [5.2, 2.4, 1.58], r: [1.6, 4.7, 1.46], f: 60, e: 1.32, d: [.22, .06], P: { p: [5.2, 2.45, 1.58], r: [1.7, 4.9, 1.46], f: 70, d: [0, .22] } },
  { t: 6, p: [4.62, 1.3, 1.6], r: [2.45, 6.2, 1.34], f: 62, e: 1.32, d: [.26, .06], P: { p: [4.35, 1.0, 1.6], r: [2.9, 6.2, 1.36], f: 72, d: [0, .24] } },
  { t: 6.4, p: [4.15, 1.15, 1.6], r: [2.55, 6.2, 1.34], f: 62, e: 1.32, d: [.24, .06], P: { p: [3.7, .95, 1.6], r: [2.6, 6.2, 1.36], f: 72, d: [0, .24] } },
  { t: 7, p: [3.02, 1.86, 1.52], r: [3.24, 2.62, .74], f: 50, e: 1.3, d: [-.46, 0], P: { p: [3.1, 1.8, 1.56], r: [3.16, 2.6, .74], f: 58, d: [0, .2] } },
  { t: 7.6, p: [2.92, 1.98, 1.44], r: [3.26, 2.7, .74], f: 50, e: 1.3, d: [-.46, 0], P: { p: [3.0, 1.95, 1.46], r: [3.18, 2.7, .74], f: 58, d: [0, .1] } },
  { t: 8, p: [1.95, 3.5, 1.6], r: [1.7, 7.8, 1.5], f: 56, e: 1.32, P: { f: 68 } },
  { t: 8.5, p: [1.62, 6.2, 1.58], r: [2.8, 9.2, 1.5], f: 58, e: 1.32, d: [0, .1], P: { f: 70, d: [0, .12] } },
  { t: 9, p: [1.55, 8.35, 1.54], r: [4.9, 8.55, 1.5], f: 58, e: 1.26, d: [0, .27], P: { p: [1.75, 7.6, 1.54], r: [4.9, 7.62, 1.5], f: 62, d: [0, .3] } },
  { t: 10, p: [1.55, 10.35, 1.54], r: [4.9, 10.2, 1.5], f: 58, e: 1.26, d: [0, .27], P: { p: [1.75, 11.2, 1.54], r: [4.9, 11.15, 1.5], f: 62, d: [0, .3] } },
  { t: 10.6, p: [2.1, 9.75, 1.58], r: [2.45, 12.4, 1.6], f: 58, e: 1.3, d: [0, .2], P: { p: [1.8, 9.75, 1.58], r: [1.74, 12.4, 1.6], f: 66, d: [0, .26] } },
  { t: 10.9, p: [2.25, 9.6, 1.58], r: [2.5, 12.4, 1.6], f: 58, e: 1.3, d: [0, .2], P: { p: [2.95, 9.7, 1.58], r: [3.2, 12.4, 1.6], f: 68, d: [0, .24] } },
  { t: 11.2, p: [1.72, 7.0, 1.6], r: [1.95, 12.4, 1.55], f: 58, e: 1.32, d: [.12, .04], P: { f: 68, d: [0, .2] } },
  { t: 12, p: [1.86, 3.3, 1.6], r: [2.35, 8.2, 1.5], f: 60, e: 1.32, d: [.24, .05], P: { p: [2.1, 3.2, 1.6], r: [2.5, 8.2, 1.5], f: 70, d: [0, .24] } },
  { t: 12.6, p: [2.02, .95, 1.62], r: [2.45, 6.2, 1.55], f: 60, e: 1.38, d: [.1, 0], P: { f: 70, d: [0, .12] } },
  { t: 13, p: [2.05, -.55, 1.64], r: [2.5, 6.0, 1.68], f: 58, e: 1.45, P: { f: 68 } },
  { t: 13.5, p: [2.6, -3.6, 1.6], r: [3.9, 4.0, 1.95], f: 52, e: 1.9, P: { p: [3.2, -4.4, 1.6], r: [4.3, 4.0, 2.0], f: 64 } },
  { t: 14, p: [6.1, -9.4, 1.5], r: [6.0, 0, 2.55], f: 46, e: 2.1, d: [0, .3], P: { p: [6.4, -11.2, 1.5], r: [6.4, 0, 2.5], f: 62, d: [0, .4] } },
];

// Milieu de l'espace libre au-dessus de chaque texte (0 : centre de l'image, 1 : haut) sur le téléphone qui a servi à régler les vues, 390 x 844.
// Plus haut pour les photos : une rangée de cadres entière vaut mieux que deux coupées.
export const LIBRE = { accueil: .383, facade: .299, bar: .256, salle: .4, photos: .42, ambiance: .159, avis: .503 };
// Haut du mur de photos sur écran large, dans la même unité, avec un peu d'air : la barre du menu ne doit pas le recouvrir
export const HAUT_DU_MUR = .78;

const lisse = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k;

function clef(k, v) {
  const q = { ...k, ...(k.P || {}) }, m = (a, b) => a.map((x, i) => mix(x, b[i], v));
  return [...m(k.p, q.p), ...m(k.r, q.r), mix(k.f, q.f, v), k.e, ...m(k.d || [0, 0], (k.P || {}).d || [0, 0])];
}

/** 1 : écran vertical, 0 : écran large. */
export const vertical = (ratio) => 1 - lisse(.62, 1.35, ratio);

/** Interpolation d'Hermite (tangentes de Catmull-Rom non uniformes, bornées aux arrêts). */
export function creerParcours() {
  let table = [], v0 = -1;
  return function etat(t, ratio) {
    const v = vertical(ratio);
    if (v !== v0) { table = CLES.map((k) => clef(k, v)); v0 = v; }
    const n = CLES.length; t = Math.min(CLES[n - 1].t, Math.max(CLES[0].t, t));
    let i = 0; while (i < n - 2 && t > CLES[i + 1].t) i++;
    const t0 = CLES[i].t, t1 = CLES[i + 1].t, h = t1 - t0, s = (t - t0) / h, A = table[i], B = table[i + 1];
    const tan = (j, c) => {
      if (j === 0 || j === n - 1) return 0;
      const a = (table[j][c] - table[j - 1][c]) / (CLES[j].t - CLES[j - 1].t), b = (table[j + 1][c] - table[j][c]) / (CLES[j + 1].t - CLES[j].t);
      if (a * b <= 0) return 0;                       // pas de dépassement : la caméra ne traverse pas les murs
      const ha = CLES[j].t - CLES[j - 1].t, hb = CLES[j + 1].t - CLES[j].t;
      return 3 * (ha + hb) / ((2 * hb + ha) / a + (hb + 2 * ha) / b);
    };
    const s2 = s * s, s3 = s2 * s, o = A.map((a, c) => (2 * s3 - 3 * s2 + 1) * a + (s3 - 2 * s2 + s) * h * tan(i, c) + (3 * s2 - 2 * s3) * B[c] + (s3 - s2) * h * tan(i + 1, c));
    return { p: [o[0], o[2], -o[1]], r: [o[3], o[5], -o[4]], f: o[6], e: o[7], d: { x: o[8], y: o[9] } };
  };
}
export { lisse, mix };
