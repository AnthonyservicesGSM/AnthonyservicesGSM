import { SALON, SAPIN, volume } from '../noyau/plan';
/** Place de chaque modèle 3D (mètres, degrés). Utilisé par le rendu et par la cuisson de la lumière. */
export interface Pose {
  m: string; // modèle
  x: number;
  y?: number;
  z: number;
  /** rotation en degrés autour de Y */
  r?: number;
  /** échelle uniforme, ou taille voulue [largeur, hauteur, profondeur] en mètres */
  e?: number;
  t?: [number, number, number];
  /** accroché au mur : la profondeur se compte depuis le mur */
  mural?: boolean;
}
const V = (id: string) => volume(id);
export const POSES: Pose[] = [
  { m: 'sofa_03', x: V('canape').x, z: V('canape').z, r: -90, t: [2.6, 1.06, 1.0] },
  { m: 'ArmChair_01', x: V('fauteuil').x, z: V('fauteuil').z, r: -72, e: 1 },
  { m: 'gothic_coffee_table', x: V('table-basse').x, z: V('table-basse').z, t: [0.7, 0.45, 1.2] },
  { m: 'ClassicConsole_01', x: 2.9, z: 4.68, r: 180, e: 1 },
  { m: 'vintage_cabinet_01', x: 5.66, z: -2.6, r: -90, e: 1 },
  { m: 'vintage_grandfather_clock_01', x: 5.77, z: -0.72, r: -90, e: 1 },
  { m: 'side_table_tall_01', x: V('gueridon').x, z: V('gueridon').z, e: 1 },
  { m: 'Chandelier_02', x: 0, y: 3.86, z: 0.6, e: 1.62 },
  { m: 'ornate_mirror_01', x: 2.9, y: 1.32, z: SALON.z1 - 0.005, r: 180, e: 1.62, mural: true },
  { m: 'fancy_picture_frame_01', x: -3.5, y: 1.85, z: SALON.z1 - 0.005, r: 180, e: 1.75, mural: true },
  { m: 'hanging_picture_frame_03', x: -1.7, y: 1.95, z: SALON.z1 - 0.005, r: 180, e: 1.2, mural: true },
  { m: 'hanging_picture_frame_03', x: 1.35, y: 2.25, z: SALON.z1 - 0.005, r: 180, e: 0.9, mural: true },
  { m: 'fancy_picture_frame_02', x: SALON.x0 + 0.005, y: 1.75, z: 3.55, r: 90, e: 1.15, mural: true },
  { m: 'brass_candleholders', x: 2.9, y: 0.95, z: 4.72, r: 180, e: 0.92 },
  { m: 'potted_plant_01', x: 5.45, z: -4.42, r: 40, e: 1.18 },
  { m: 'potted_plant_01', x: -5.55, z: 4.52, r: 200, e: 1.05 },
  { m: 'potted_plant_02', x: -5.5, z: -4.5, r: 0, e: 0.95 },
  { m: 'wicker_basket_01', x: -5.7, z: 2.5, r: 0, t: [0.44, 0.17, 0.36] },
  { m: 'wooden_bucket_02', x: SAPIN.x, z: SAPIN.z, r: 20, t: [0.78, 0.44, 0.78] },
  { m: 'tea_set_01', x: 5.55, y: 0.92, z: -2.6, r: -90, e: 0.62 },
  { m: 'book_encyclopedia_set_01', x: V('gueridon').x, y: 0.76, z: V('gueridon').z, r: 30, e: 0.6 },
  // cuisine
  { m: 'electric_stove', x: 9.69, z: 1.25, r: -90, t: [0.6, 0.93, 0.65] },
  { m: 'modern_ceiling_lamp_01', x: 7.95, y: 1.72, z: 2.4, e: 1.12 },
  { m: 'vintage_electric_kettle', x: 9.68, y: 0.93, z: 1.05, r: 150, e: 0.8 },
  { m: 'brass_pot_01', x: 9.7, y: 0.92, z: 2.3, r: 15, e: 0.9 },
  { m: 'strawberry_chocolate_cake', x: 7.93, y: 0.92, z: 2.05, e: 1.15 },
  { m: 'wooden_cutting_board', x: 7.95, y: 0.92, z: 2.78, r: 80, e: 0.95 },
  { m: 'croissant', x: 7.9, y: 0.955, z: 2.7, r: 60, e: 0.9 },
  { m: 'croissant', x: 7.99, y: 0.955, z: 2.86, r: -20, e: 0.86 },
  { m: 'potted_plant_02', x: 9.62, y: 0.92, z: 4.6, r: 90, e: 0.6 },
];

