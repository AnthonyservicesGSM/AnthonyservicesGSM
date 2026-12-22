/**
 * PLAN DE LA MAISON — source unique des dimensions.
 * 1 unité = 1 mètre. Y = hauteur, +X = est, -Z = nord. Origine = centre du sol du salon.
 * Les colliders, le rendu, la lumière et les tests lisent tous ce fichier.
 */
export const SALON = { x0: -6, x1: 6, z0: -5, z1: 5, h: 5.5 } as const;
export const MUR = 0.25;
export const CUISINE = { x0: 6 + MUR, x1: 10, z0: -1, z1: 5, h: 2.8 } as const;
export const OUVERTURE = { z0: 0, z1: 3, h: 2.35 } as const;
export const BAIE = { x0: -4, x1: 4, h: 4.3, porteX0: 2.6, porteX1: 4.0 } as const;
export const PORTE = { x: 0, l: 1.1, h: 2.15 } as const;
export const SAPIN = { x: -3.5, z: -2.5, h: 4.2, r: 1.2 } as const;
export const TRAIN = { x: SAPIN.x, z: SAPIN.z, r: 1.6 } as const;
export const CHEMINEE = { x0: -6, x1: -5.4, z0: -0.1, z1: 2.1, zc: 1.0, manteau: 1.3 } as const;
export const COMPTE = { x: -5.7, y: 2.7, z: 1.0, taille: 1.6 } as const;
export const DEPART = { x: 0, z: 3.8 } as const;
export const JOUEUR = { rayon: 0.3, hauteur: 1.7 } as const;

export interface Volume {
  id: string;
  forme: 'boite' | 'cylindre';
  x: number;
  z: number;
  /** boîte : largeur selon X et profondeur selon Z ; cylindre : rayon */
  lx: number;
  lz: number;
  y0?: number;
  h: number;
  /** solide = bloque le joueur ; reserve = place gardée libre pour les parties 2 et 3 */
  type: 'solide' | 'reserve';
}
const boite = (id: string, x: number, z: number, lx: number, lz: number, h: number, type: Volume['type'] = 'solide', y0 = 0): Volume => ({ id, forme: 'boite', x, z, lx, lz, h, type, y0 });
const cyl = (id: string, x: number, z: number, r: number, h: number, type: Volume['type'] = 'solide'): Volume => ({ id, forme: 'cylindre', x, z, lx: r, lz: r, h, type, y0: 0 });

export const VOLUMES: Volume[] = [
  cyl('sapin', SAPIN.x, SAPIN.z, SAPIN.r, SAPIN.h),
  boite('cheminee', -5.7, 1.0, 0.6, 2.2, 1.42),
  boite('pare-feu', -5.22, 1.0, 0.14, 1.3, 0.8),
  boite('canape', -1.8, 1.2, 1.0, 2.6, 1.05),
  boite('table-basse', -3.4, 1.2, 0.7, 1.2, 0.45),
  boite('commande-train', -1.85, -1.35, 0.26, 0.26, 0.95),
  boite('buffet', 5.66, -2.6, 0.67, 2.02, 2.24),
  boite('horloge', 5.78, -0.72, 0.43, 0.63, 2.19),
  boite('console', 2.9, 4.68, 1.54, 0.59, 0.95),
  cyl('fauteuil', 3.85, -2.05, 0.5, 1.07),
  cyl('gueridon', 4.35, -1.32, 0.19, 0.76),
  cyl('plante-nord-est', 5.45, -4.42, 0.34, 1.6),
  cyl('plante-nord-ouest', -5.5, -4.5, 0.32, 0.9),
  cyl('plante-sud-ouest', -5.55, 4.52, 0.32, 1.5),
  boite('panier-buches', -5.7, 2.5, 0.44, 0.36, 0.4),
  // Cuisine : volumes simples, détaillés dans la partie 2
  boite('plan-est', 9.7, 2.0, 0.6, 6.0, 0.92),
  boite('plan-nord', 7.825, -0.7, 3.15, 0.6, 0.92),
  boite('ilot', 7.95, 2.4, 0.8, 1.6, 0.92),
  // Emplacements réservés (parties 2 et 3)
  cyl('reserve-panier-chat', -4.8, 2.9, 0.35, 0.2, 'reserve'),
  boite('reserve-piano', -3.5, 4.67, 1.5, 0.62, 1.2, 'reserve'),
  boite('reserve-banc', -3.5, 3.85, 0.9, 0.35, 0.5, 'reserve'),
  boite('reserve-litiere', 5.4, 4.4, 0.5, 0.4, 0.2, 'reserve'),
];

/** Murs (volumes de collision, épaisseur 0,25 m). x0,x1,z0,z1,y0,y1 */
export const MURS: [number, number, number, number, number, number][] = [
  [SALON.x0 - MUR, SALON.x0, SALON.z0 - MUR, SALON.z1 + MUR, 0, SALON.h], // ouest
  [SALON.x0, SALON.x1, SALON.z1, SALON.z1 + MUR, 0, SALON.h], // sud (porte fermée)
  [SALON.x0, SALON.x1 + MUR, SALON.z0 - MUR, SALON.z0, 0, SALON.h], // nord (vitre fermée)
  [SALON.x1, SALON.x1 + MUR, SALON.z0, OUVERTURE.z0, 0, SALON.h], // est, au nord du passage
  [SALON.x1, SALON.x1 + MUR, OUVERTURE.z1, SALON.z1 + MUR, 0, SALON.h], // est, au sud du passage
  [SALON.x1, SALON.x1 + MUR, OUVERTURE.z0, OUVERTURE.z1, OUVERTURE.h, SALON.h], // linteau
  [CUISINE.x0, CUISINE.x1, CUISINE.z0 - MUR, CUISINE.z0, 0, CUISINE.h],
  [CUISINE.x0, CUISINE.x1, CUISINE.z1, CUISINE.z1 + MUR, 0, CUISINE.h],
  [CUISINE.x1, CUISINE.x1 + MUR, CUISINE.z0, CUISINE.z1, 0, CUISINE.h],
  [CUISINE.x0, CUISINE.x1, CUISINE.z0, CUISINE.z1, CUISINE.h, CUISINE.h + 0.25], // plafond cuisine
  [SALON.x0, SALON.x1, SALON.z0, SALON.z1, SALON.h, SALON.h + 0.25], // plafond salon
  [SALON.x0 - 1, CUISINE.x1 + 1, SALON.z0 - 1, SALON.z1 + 1, -0.5, 0], // sol
  [-6, -5.7, 0, 2, 1.42, SALON.h], // conduit de cheminée
];

/** Distance au sol entre un point et le bord d'un volume (0 si dedans). */
export function distanceVolume(v: Volume, x: number, z: number): number {
  if (v.forme === 'cylindre') return Math.max(0, Math.hypot(x - v.x, z - v.z) - v.lx);
  return Math.hypot(Math.max(0, Math.abs(x - v.x) - v.lx / 2), Math.max(0, Math.abs(z - v.z) - v.lz / 2));
}

export function seChevauchent(a: Volume, b: Volume, tolerance = 0.001): boolean {
  if (a.forme === 'cylindre') return distanceVolume(b, a.x, a.z) < a.lx - tolerance;
  if (b.forme === 'cylindre') return seChevauchent(b, a, tolerance);
  return Math.abs(a.x - b.x) < (a.lx + b.lx) / 2 - tolerance && Math.abs(a.z - b.z) < (a.lz + b.lz) / 2 - tolerance;
}
export const volume = (id: string): Volume => {
  const v = VOLUMES.find((q) => q.id === id);
  if (!v) throw new Error('Volume inconnu : ' + id);
  return v;
};
