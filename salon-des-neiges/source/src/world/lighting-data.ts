/** Lumières : les mêmes valeurs servent au rendu temps réel et au précalcul. */
export type LightDef = {
  name: string;
  pos: [number, number, number];
  color: [number, number, number];
  /** candelas */
  power: number;
  radius: number;
  /** calculée en direct dans le navigateur (seuls ses rebonds sont précalculés) */
  live?: boolean;
  spot?: { target: [number, number, number]; angle: number; penumbra: number };
};
export const LIGHTS: LightDef[] = [
  { name: 'key', pos: [0.5, 5.05, 0.9], color: [1, 0.76, 0.5], power: 42, radius: 0.35, live: true, spot: { target: [-1.3, 0, -0.1], angle: 1.12, penumbra: 0.75 } },
  { name: 'fire', pos: [-5.12, 0.55, 1.0], color: [1, 0.45, 0.14], power: 9, radius: 0.2, live: true },
  { name: 'chandelier', pos: [0, 3.95, 0], color: [1, 0.74, 0.46], power: 15, radius: 0.45 },
  { name: 'lamp', pos: [-1.8, 1.55, 2.78], color: [1, 0.66, 0.35], power: 5.5, radius: 0.14 },
  { name: 'pendant1', pos: [8.05, 1.85, 1.1], color: [1, 0.76, 0.5], power: 3, radius: 0.12 },
  { name: 'pendant2', pos: [8.05, 1.85, 2.1], color: [1, 0.76, 0.5], power: 3, radius: 0.12 },
  { name: 'kitchen', pos: [8.2, 2.8, 2.0], color: [1, 0.8, 0.58], power: 11, radius: 0.7 },
  { name: 'mantel1', pos: [-5.5, 1.78, 0.15], color: [1, 0.55, 0.2], power: 0.7, radius: 0.05 },
  { name: 'mantel2', pos: [-5.5, 1.78, 1.85], color: [1, 0.55, 0.2], power: 0.7, radius: 0.05 },
  { name: 'gallery', pos: [3.6, 4.6, -1.5], color: [1, 0.77, 0.52], power: 9, radius: 0.5 },
];
/** Encodage : valeur stockée = racine(E / MAX). */
export const BAKE_MAX = 10;
