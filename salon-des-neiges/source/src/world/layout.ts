/**
 * PLAN DE LA MAISON — source unique de vérité.
 * 1 unité = 1 mètre. +X = est, -Z = nord. Origine = centre du sol du salon.
 * Ce fichier est lu par le décor, les collisions, la caméra ET par le
 * vérificateur de plan (npm run plan / npm test).
 */

export const WALL = 0.25;
export const SALON = { x0: -6, x1: 6, z0: -5, z1: 5, h: 5.5 } as const;
export const KITCHEN = { x0: 6.25, x1: 10, z0: -1, z1: 5, h: 3.0 } as const;
/** Baie vitrée, mur nord. */
export const BAY = { x0: -4, x1: 4, h: 4.3, doorX0: 2.6, doorX1: 4.0 } as const;
/** Ouverture salon -> cuisine, mur est. */
export const OPENING = { z0: 0, z1: 3, h: 2.4 } as const;
/** Porte d'entrée, mur sud. */
export const DOOR = { x: 0, w: 1.1, h: 2.15 } as const;
export const START = { x: 0, z: 3.8 } as const;

export const TREE = { x: -3.5, z: -2.5, h: 4.2, r: 1.2 } as const;
export const TRAIN = { x: -3.5, z: -2.5, r: 1.6 } as const;
/** Petit poste de commande du train (bouton marche/arrêt). */
export const STATION = { x: -2.12, z: -1.12, h: 0.86 } as const;
/** Cheminée blanche : volume plein, foyer horizontal vitré (z0..z1, y0..y1) et banc saillant. */
export const FIREPLACE = { z: 1.0, w: 2.2, d: 0.6, breast: 0.5, hearth: { z0: 0.12, z1: 1.88, y0: 0.44, y1: 0.98 }, bench: 0.34 } as const;
export const COUNTDOWN = { x: SALON.x0 + FIREPLACE.breast, y: 2.7, z: 1.0, size: 1.6 } as const;
export const SOFA = { x: -1.8, z: 1.2, w: 1.0, d: 2.6, h: 0.86, seat: 0.48 } as const;
export const TABLE = { x: -3.4, z: 1.2, w: 0.7, d: 1.2, h: 0.42 } as const;
/** Grand tapis rond du coin salon, et le petit du coin lecture. */
export const RUGS = [{ x: -3.1, z: 1.2, r: 1.85 }, { x: 3.35, z: -2.95, r: 1.05 }] as const;
export const PLAQUE = { x: 1.05, y: 1.5, z: SALON.z1 } as const;

/** Rangements de la cuisine qui s'ouvrent, tous contre le mur est ; z0..z1 : largeur, shelf : hauteur de l'étagère du milieu. */
const UNIT = 5.29 / 9;
export const STORES = {
  pantry: { z0: -1, z1: -1 + UNIT, y0: 0.09, y1: 0.86, shelf: 0.11 },
  sweets: { z0: 0.02, z1: 1.05, y0: 1.5, y1: 2.3, shelf: 1.92 },
  cups: { z0: 2.25, z1: 3.27, y0: 1.5, y1: 2.3, shelf: 1.92 },
  drawers: { z0: 4.29 - UNIT, z1: 4.29, y0: 0.09, y1: 0.86, shelf: 0.5 },
  fridge: { z0: 4.33, z1: 4.97, y0: 1.195, y1: 2.04, shelf: 1.58 },
} as const;
/** Piano droit contre le mur sud : on en joue face au sud, les graves sont donc du côté +X. keyY : dessus des touches, keyZ : leur bord, vers le joueur. */
export const PIANO = { x: -3.5, z: 4.67, w: 1.5, d: 0.65, h: 1.25, keys: 1.23, keyY: 0.735, keyZ: 4.38, keyLen: 0.15 } as const;
/** Enceintes : quatre dans les angles du salon, une dans la cuisine. */
export const SPEAKERS = [{ x: -5.7, y: 2.4, z: -4.7 }, { x: 5.7, y: 2.4, z: -4.7 }, { x: -5.7, y: 2.4, z: 4.7 }, { x: 5.7, y: 2.4, z: 4.7 }, { x: 6.6, y: 2.4, z: -0.72 }] as const;
/** Distributeur de boissons chaudes, sur le plan de travail. */
export const DISPENSER = { x: 9.74, y: 0.92, z: 1.62 } as const;

export type Footprint = {
  id: string;
  label: string;
  shape: 'box' | 'cyl';
  x: number;
  z: number;
  /** boîte : dimension selon X ; cylindre : diamètre */
  w: number;
  /** boîte : dimension selon Z (ignoré pour un cylindre) */
  d: number;
  h: number;
  y0?: number;
  /** le joueur est bloqué */
  solid: boolean;
  /** la caméra est bloquée (objets hauts) */
  camera?: boolean;
  /** emplacement gardé libre pour la suite */
  reserved?: boolean;
  /** chevauchement voulu (train sous le sapin, tapis sous les meubles) */
  under?: boolean;
};

export const FOOTPRINTS: Footprint[] = [
  { id: 'tree', label: 'Sapin', shape: 'cyl', x: TREE.x, z: TREE.z, w: TREE.r * 2, d: TREE.r * 2, h: TREE.h, solid: true, camera: true },
  { id: 'train', label: 'Train', shape: 'cyl', x: TRAIN.x, z: TRAIN.z, w: TRAIN.r * 2 + 0.2, d: TRAIN.r * 2 + 0.2, h: 0.2, solid: false, under: true },
  { id: 'station', label: 'Poste du train', shape: 'cyl', x: STATION.x, z: STATION.z, w: 0.26, d: 0.26, h: STATION.h, solid: true },
  { id: 'fireplace', label: 'Cheminée', shape: 'box', x: SALON.x0 + FIREPLACE.d / 2, z: FIREPLACE.z, w: FIREPLACE.d, d: FIREPLACE.w, h: SALON.h, solid: true, camera: true },
  { id: 'sofa', label: 'Canapé', shape: 'box', x: SOFA.x, z: SOFA.z, w: SOFA.w, d: SOFA.d, h: SOFA.h, solid: true },
  { id: 'table', label: 'Table basse', shape: 'box', x: TABLE.x, z: TABLE.z, w: TABLE.w, d: TABLE.d, h: TABLE.h, solid: true },
  { id: 'pouf', label: 'Pouf', shape: 'cyl', x: -5.5, z: -0.6, w: 0.52, d: 0.52, h: 0.42, solid: true },
  { id: 'lamp', label: 'Lampadaire', shape: 'cyl', x: -1.8, z: 2.78, w: 0.36, d: 0.36, h: 1.75, solid: true },
  { id: 'shelf', label: 'Étagère', shape: 'box', x: 5.76, z: -2.6, w: 0.48, d: 2.4, h: 2.45, solid: true, camera: true },
  { id: 'armchair', label: 'Fauteuil', shape: 'cyl', x: 3.35, z: -2.95, w: 0.94, d: 0.94, h: 0.95, solid: true },
  { id: 'side', label: 'Guéridon', shape: 'cyl', x: 4.3, z: -3.35, w: 0.42, d: 0.42, h: 0.5, solid: true },
  { id: 'plant-ne', label: 'Plante', shape: 'cyl', x: 5.4, z: -4.35, w: 0.7, d: 0.7, h: 1.3, solid: true },
  { id: 'plant-sw', label: 'Plante', shape: 'cyl', x: -5.45, z: 4.4, w: 0.7, d: 0.7, h: 1.3, solid: true },
  { id: 'cat', label: 'Panier du chat', shape: 'cyl', x: -4.8, z: 2.95, w: 0.8, d: 0.8, h: 0.2, solid: true },
  { id: 'piano', label: 'Piano', shape: 'box', x: PIANO.x, z: PIANO.z, w: PIANO.w, d: PIANO.d, h: PIANO.h, solid: true },
  { id: 'bench', label: 'Banc', shape: 'box', x: -3.5, z: 3.85, w: 0.75, d: 0.35, h: 0.5, solid: true },
  { id: 'litter', label: 'Litière', shape: 'box', x: 5.4, z: 4.4, w: 0.7, d: 0.5, h: 0.16, solid: true },
  { id: 'bowls', label: 'Gamelles du chat', shape: 'box', x: 7.3, z: -0.74, w: 0.82, d: 0.38, h: 0.1, solid: true },
  { id: 'counter-e', label: 'Plan de travail', shape: 'box', x: 9.7, z: 1.65, w: 0.6, d: 5.3, h: 0.92, solid: true },
  { id: 'fridge', label: 'Réfrigérateur', shape: 'box', x: 9.65, z: 4.65, w: 0.7, d: 0.7, h: 2.05, solid: true, camera: true },
  { id: 'island', label: 'Îlot', shape: 'box', x: 8.05, z: 1.6, w: 0.85, d: 1.9, h: 0.92, solid: true },
  { id: 'stool-1', label: 'Tabouret', shape: 'cyl', x: 7.35, z: 1.05, w: 0.48, d: 0.48, h: 0.75, solid: true },
  { id: 'stool-2', label: 'Tabouret', shape: 'cyl', x: 7.35, z: 2.15, w: 0.48, d: 0.48, h: 0.75, solid: true },
];

/** Murs et cloisons pleins : boîtes [x0, x1, y0, y1, z0, z1]. */
export type WallBox = [number, number, number, number, number, number];
export const WALLS: WallBox[] = [
  // nord (de part et d'autre de la baie, puis linteau)
  [SALON.x0 - WALL, BAY.x0, 0, SALON.h, SALON.z0 - WALL, SALON.z0],
  [BAY.x1, SALON.x1 + WALL, 0, SALON.h, SALON.z0 - WALL, SALON.z0],
  [BAY.x0, BAY.x1, BAY.h, SALON.h, SALON.z0 - WALL, SALON.z0],
  // ouest
  [SALON.x0 - WALL, SALON.x0, 0, SALON.h, SALON.z0, SALON.z1],
  // sud (porte)
  [SALON.x0 - WALL, DOOR.x - DOOR.w / 2, 0, SALON.h, SALON.z1, SALON.z1 + WALL],
  [DOOR.x + DOOR.w / 2, SALON.x1 + WALL, 0, SALON.h, SALON.z1, SALON.z1 + WALL],
  [DOOR.x - DOOR.w / 2, DOOR.x + DOOR.w / 2, DOOR.h, SALON.h, SALON.z1, SALON.z1 + WALL],
  // est (ouverture cuisine)
  [SALON.x1, SALON.x1 + WALL, 0, SALON.h, SALON.z0, OPENING.z0],
  [SALON.x1, SALON.x1 + WALL, 0, SALON.h, OPENING.z1, SALON.z1],
  [SALON.x1, SALON.x1 + WALL, OPENING.h, SALON.h, OPENING.z0, OPENING.z1],
  // cuisine
  [KITCHEN.x0, KITCHEN.x1 + WALL, 0, KITCHEN.h, KITCHEN.z0 - WALL, KITCHEN.z0],
  [KITCHEN.x1, KITCHEN.x1 + WALL, 0, KITCHEN.h, KITCHEN.z0, KITCHEN.z1],
  [KITCHEN.x0, KITCHEN.x1 + WALL, 0, KITCHEN.h, KITCHEN.z1, KITCHEN.z1 + WALL],
];
/** Parois fermées mais non maçonnées : verre et porte. */
export const PANES: WallBox[] = [
  [BAY.x0, BAY.doorX0, 0, BAY.h, SALON.z0 - 0.16, SALON.z0 - 0.04],
  [BAY.doorX0, BAY.doorX1, BAY.h - 0.04, BAY.h, SALON.z0 - 0.16, SALON.z0 - 0.04],
  [DOOR.x - DOOR.w / 2, DOOR.x + DOOR.w / 2, 0, DOOR.h, SALON.z1 + 0.02, SALON.z1 + 0.12],
];

/** Porte coulissante de la baie, fermée. Elle glisse vers l'ouest de DOOR_SLIDE et laisse 1,3 m de passage. */
export const SLIDER: WallBox = [BAY.doorX0, BAY.doorX1, 0, BAY.h, SALON.z0 - 0.16, SALON.z0 - 0.04];
export const DOOR_SLIDE = 1.32;

/* ------------------------------------------------------------------ dehors */
/** Terrain visible de 80 × 80 m, et partie où l'on marche (clôture, rochers et sapins en marquent la fin). */
export const YARD = { x0: -40, x1: 40, z0: -62, z1: 18, walk: { x0: -20, x1: 20, z0: -34, z1: SALON.z0 - WALL } } as const;
export const TERRACE = { x0: -5.2, x1: 5.4, z0: -8, z1: SALON.z0 - WALL } as const;
/** Carré de sable, et carré de neige lisse où dessiner. */
export const SAND = { x0: 6, x1: 10, z0: -12, z1: -8 } as const;
export const SLATE = { x0: -10, x1: -6, z0: -12, z1: -8 } as const;
export const SNOWMAN = { x: 0, z: -14, r: 3 } as const;
/** Sapins du jardin : on tourne autour. */
export const FIRS = [
  { x: -6.4, z: -15.6, h: 5.4 }, { x: -12.6, z: -9.4, h: 6.2 }, { x: 6.8, z: -16.4, h: 5.8 }, { x: 13.4, z: -11.2, h: 6.6 }, { x: -3.4, z: -21.4, h: 6.6 }, { x: 4, z: -23.8, h: 7.2 },
  { x: 11.2, z: -21.6, h: 6.4 }, { x: -10.8, z: -22.4, h: 7 }, { x: -16.4, z: -15.8, h: 6.8 }, { x: 16.8, z: -17.4, h: 7 }, { x: -7.4, z: -29.2, h: 7.4 }, { x: 8.4, z: -29.6, h: 7.2 },
] as const;
export const ROCKS = [{ x: -15.6, z: -7.6, r: 0.9 }, { x: 15.4, z: -26.4, r: 1.2 }, { x: -15.8, z: -26.8, r: 1.1 }, { x: 1.2, z: -30.4, r: 0.8 }, { x: 16.6, z: -7.4, r: 0.8 }] as const;
/** largeur d'un sapin à hauteur d'homme */
export const firRadius = (h: number) => 0.2 * h;
const step01 = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const away = (r: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number) => Math.hypot(Math.max(0, r.x0 - x, x - r.x1), Math.max(0, r.z0 - z, z - r.z1));
/** Hauteur du sol : 0 dans la maison et sur la terrasse, douces dunes dehors, talus à la limite du jardin. */
export function groundAt(x: number, z: number) {
  if (z > SALON.z0 - WALL && x > SALON.x0 - WALL && x < KITCHEN.x1 + WALL && z < SALON.z1 + WALL) return 0;
  const deck = away(TERRACE, x, z);
  if (deck <= 0) return 0;
  const flat = Math.min(deck, away(SAND, x, z), away(SLATE, x, z), Math.max(0, Math.hypot(x - SNOWMAN.x, z - SNOWMAN.z) - SNOWMAN.r), away({ x0: -7, x1: 11, z0: -5.3, z1: 6 }, x, z));
  const dunes = 0.16 * Math.sin(x * 0.34 + 1.3) * Math.cos(z * 0.29) + 0.2 * Math.sin(x * 0.13 - z * 0.17) + 0.05 * Math.sin(x * 0.9 + z * 0.7);
  const w = YARD.walk, edge = Math.max(0, w.x0 + 0.6 - x, x - w.x1 + 0.6, w.z0 + 0.6 - z);
  return -0.12 * step01(0, 0.4, deck) + dunes * step01(0.4, 5, flat) + 1.5 * step01(0, 7, edge) + 0.02 * edge;
}
/** Le point est-il dehors ? */
export const isOut = (z: number) => z < SALON.z0 - WALL / 2;

const half = (f: Footprint) => (f.shape === 'cyl' ? [f.w / 2, f.w / 2] : [f.w / 2, f.d / 2]);

/** Distance horizontale entre un point et l'emprise d'un objet (0 si dedans). */
export function distanceTo(f: Footprint, x: number, z: number): number {
  if (f.shape === 'cyl') return Math.max(0, Math.hypot(x - f.x, z - f.z) - f.w / 2);
  const [hw, hd] = half(f);
  return Math.hypot(Math.max(0, Math.abs(x - f.x) - hw), Math.max(0, Math.abs(z - f.z) - hd));
}

/** Espace libre entre deux emprises (négatif = chevauchement). */
export function gap(a: Footprint, b: Footprint): number {
  if (a.shape === 'cyl' && b.shape === 'cyl') return Math.hypot(a.x - b.x, a.z - b.z) - a.w / 2 - b.w / 2;
  if (a.shape === 'cyl') return gap(b, a);
  if (b.shape === 'cyl') {
    const [hw, hd] = half(a);
    const dx = Math.abs(b.x - a.x) - hw;
    const dz = Math.abs(b.z - a.z) - hd;
    const outside = Math.hypot(Math.max(0, dx), Math.max(0, dz));
    return (outside > 0 ? outside : Math.max(dx, dz)) - b.w / 2;
  }
  const [aw, ad] = half(a);
  const [bw, bd] = half(b);
  const dx = Math.abs(a.x - b.x) - aw - bw;
  const dz = Math.abs(a.z - b.z) - ad - bd;
  if (dx < 0 && dz < 0) return Math.max(dx, dz);
  return Math.hypot(Math.max(0, dx), Math.max(0, dz));
}

export const byId = (id: string): Footprint => {
  const f = FOOTPRINTS.find((o) => o.id === id);
  if (!f) throw new Error(`Objet absent du plan : ${id}`);
  return f;
};
