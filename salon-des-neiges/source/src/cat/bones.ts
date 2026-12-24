/** Squelette du chat, partagé par la fabrication (tools/build-cat.ts) et le site. */
export type P3 = readonly [number, number, number];
/** os : nom, parent, position au repos (mètres, +Z vers l'avant) */
export const BONES: [string, number, P3][] = [
  ['hips', -1, [0, 0.19, -0.13]], ['spine', 0, [0, 0.2, -0.02]], ['chest', 1, [0, 0.2, 0.09]], ['head', 2, [0, 0.265, 0.135]],
  ['earL', 3, [0.058, 0.37, 0.165]], ['earR', 3, [-0.058, 0.37, 0.165]],
  ['armL', 2, [0.046, 0.155, 0.105]], ['foreL', 6, [0.046, 0.085, 0.09]], ['armR', 2, [-0.046, 0.155, 0.105]], ['foreR', 8, [-0.046, 0.085, 0.09]],
  ['legL', 0, [0.052, 0.165, -0.125]], ['shinL', 10, [0.052, 0.085, -0.15]], ['legR', 0, [-0.052, 0.165, -0.125]], ['shinR', 12, [-0.052, 0.085, -0.15]],
  ['t0', 0, [0, 0.215, -0.19]], ['t1', 14, [0, 0.232, -0.25]], ['t2', 15, [0, 0.248, -0.31]], ['t3', 16, [0, 0.263, -0.37]], ['t4', 17, [0, 0.276, -0.425]],
];
export const I = Object.fromEntries(BONES.map(([n], i) => [n, i]));
export const at = (n: string) => BONES[I[n]][2];
/** bouts des pattes au repos : avant gauche, avant droite, arrière gauche, arrière droite */
export const PAWS: P3[] = [[0.046, 0.02, 0.108], [-0.046, 0.02, 0.108], [0.052, 0.02, -0.128], [-0.052, 0.02, -0.128]];
