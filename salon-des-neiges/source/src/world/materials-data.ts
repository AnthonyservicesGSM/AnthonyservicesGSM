/** Matériaux : partagé entre la fabrication (tools/) et le site (src/). */
export type MatDef = {
  /** préfixe des fichiers media/tex/…/<tex>_{diff,nor,arm}.ktx2 */
  tex?: string;
  maps?: ('diff' | 'nor' | 'arm')[];
  /** jeu de reliefs emprunté à un autre matériau */
  norFrom?: string;
  /** mètres couverts par une répétition */
  scale?: number;
  color?: number;
  rough?: number;
  metal?: number;
  nor?: number;
  /** réflectance moyenne (linéaire) utilisée par le précalcul de lumière */
  alb: [number, number, number];
  double?: boolean;
  mask?: boolean;
  glass?: boolean;
  vcolor?: boolean;
  emissive?: number;
  glow?: number;
  /** texture non répétée (modèle avec son propre dépliage) */
  own?: boolean;
  /** éclaircit une texture trop sombre */
  gain?: number;
  /** intensité des reflets d'environnement */
  env?: number;
};

const ALL: ('diff' | 'nor' | 'arm')[] = ['diff', 'nor', 'arm'];
const DN: ('diff' | 'nor' | 'arm')[] = ['diff', 'nor'];

export const MATERIALS: Record<string, MatDef> = {
  floor: { tex: 'floor', maps: ALL, scale: 2.88, color: 0xe8d2b8, nor: 0.8, alb: [0.3, 0.19, 0.1] },
  plaster: { tex: 'plaster', maps: DN, scale: 1.6, color: 0xfff3dd, rough: 0.92, nor: 0.7, alb: [0.72, 0.64, 0.51] },
  wood: { tex: 'wood', maps: ALL, scale: 1.3, color: 0xd9a877, nor: 0.8, alb: [0.2, 0.11, 0.06] },
  brick: { tex: 'brick', maps: ALL, scale: 1.05, color: 0xffe6d6, nor: 1.2, alb: [0.17, 0.09, 0.07] },
  soot: { tex: 'brick', maps: ALL, scale: 1.05, color: 0x5a463c, nor: 1.2, alb: [0.05, 0.03, 0.025] },
  velvet: { tex: 'velvet', maps: ALL, scale: 0.7, color: 0xb86a6c, rough: 1, nor: 0.7, alb: [0.22, 0.02, 0.03], double: true },
  check: { tex: 'check', maps: ALL, scale: 0.42, nor: 1, alb: [0.35, 0.15, 0.14], double: true },
  wool: { tex: 'wool', maps: ALL, scale: 0.55, color: 0xfff4e4, nor: 1, alb: [0.6, 0.53, 0.44], double: true },
  rug: { tex: 'rug', maps: ['diff'], norFrom: 'wool', scale: 0.5, rough: 1, nor: 1.1, alb: [0.22, 0.09, 0.07], own: true },
  paint: { vcolor: true, rough: 0.55, alb: [0.5, 0.5, 0.5] },
  gloss: { vcolor: true, rough: 0.18, alb: [0.6, 0.6, 0.6] },
  black: { color: 0x17181b, rough: 0.42, metal: 0.6, alb: [0.02, 0.02, 0.02] },
  gold: { color: 0xd9a441, rough: 0.28, metal: 1, alb: [0.45, 0.3, 0.1] },
  steel: { color: 0xb9bdc2, rough: 0.3, metal: 1, alb: [0.4, 0.4, 0.4] },
  shade: { color: 0xffe2b8, rough: 1, emissive: 0xffb765, glow: 1.5, alb: [0.7, 0.6, 0.4], double: true },
  bulb: { color: 0xffffff, emissive: 0xffc98a, glow: 6, alb: [0.8, 0.8, 0.8] },
  sofa: { tex: 'sofa', maps: ALL, own: true, alb: [0.42, 0.38, 0.33] },
  ctable: { tex: 'ctable', maps: ALL, own: true, alb: [0.25, 0.18, 0.12] },
  cab_a: { tex: 'cab_a', maps: ALL, own: true, color: 0xffe6d8, gain: 2.3, alb: [0.12, 0.05, 0.03] },
  cab_b: { tex: 'cab_b', maps: ALL, own: true, color: 0xffe6d8, gain: 2.3, alb: [0.12, 0.05, 0.03] },
  stool: { tex: 'stool', maps: ALL, own: true, alb: [0.09, 0.04, 0.025] },
  chandelier: { tex: 'chandelier', maps: ALL, own: true, alb: [0.35, 0.25, 0.15] },
  candle1: { tex: 'candle1', maps: ALL, own: true, alb: [0.4, 0.3, 0.15] },
  candle2: { tex: 'candle2', maps: ALL, own: true, alb: [0.4, 0.3, 0.15] },
  wax: { tex: 'wax', maps: ['diff'], own: true, rough: 0.55, emissive: 0x7a3c12, glow: 0.35, alb: [0.7, 0.6, 0.4] },
  pendant: { tex: 'pendant', maps: ALL, own: true, gain: 2.2, alb: [0.1, 0.07, 0.05] },
  frame1: { tex: 'frame1', maps: ALL, own: true, alb: [0.35, 0.24, 0.1] },
  canvas1: { tex: 'canvas1', maps: ['diff'], own: true, rough: 0.7, alb: [0.2, 0.15, 0.09] },
  frame2: { tex: 'frame2', maps: ['diff', 'arm'], own: true, alb: [0.6, 0.55, 0.48] },
  canvas2: { tex: 'canvas2', maps: ['diff'], own: true, rough: 0.8, alb: [0.35, 0.3, 0.25] },
  pot: { tex: 'pot', maps: DN, own: true, rough: 0.85, alb: [0.3, 0.13, 0.07] },
  leaves: { tex: 'leaves', maps: ['diff'], own: true, rough: 0.5, mask: true, double: true, alb: [0.07, 0.16, 0.04] },
  stove: { tex: 'stove', maps: ALL, own: true, alb: [0.6, 0.6, 0.58] },
  tea: { tex: 'tea', maps: ALL, own: true, alb: [0.7, 0.68, 0.62] },
  basket: { tex: 'basket', maps: ALL, own: true, double: true, alb: [0.12, 0.07, 0.035] },
  pan: { tex: 'pan', maps: ALL, own: true, alb: [0.3, 0.2, 0.1] },
  board: { tex: 'board', maps: ['diff'], own: true, rough: 0.6, alb: [0.35, 0.2, 0.1] },
};

/** Textures disponibles aussi en 2K (planchers et grandes surfaces). */
export const HAS_2K = new Set(['floor', 'brick', 'sofa', 'twig_diff']);
