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
const W: [number, number, number] = [1, 0.965, 0.93];
export const LIGHTS: LightDef[] = [
  { name: 'key', pos: [1.4, 5.1, 1.6], color: [1, 0.96, 0.9], power: 40, radius: 0.35, live: true, spot: { target: [-1.1, 0, -0.3], angle: 1.12, penumbra: 0.7 } },
  { name: 'fire', pos: [-4.75, 0.8, 1.0], color: [1, 0.52, 0.24], power: 2.6, radius: 0.25, live: true },
  { name: 'rings', pos: [0, 4.3, 0], color: W, power: 17, radius: 0.7 },
  // bandeau lumineux du plafond, ramené à quatre sources douces
  { name: 'cove-n', pos: [-1.5, 5.0, -4.2], color: W, power: 7, radius: 0.9 },
  { name: 'cove-s', pos: [0, 5.0, 4.2], color: W, power: 9, radius: 0.9 },
  { name: 'cove-e', pos: [4.8, 5.0, -1], color: W, power: 9, radius: 0.9 },
  { name: 'cove-w', pos: [-5, 5.0, -2.2], color: W, power: 6, radius: 0.8 },
  { name: 'lamp', pos: [-1.8, 1.6, 2.78], color: [1, 0.9, 0.78], power: 1.6, radius: 0.16 },
  { name: 'reading', pos: [4.3, 0.85, -3.35], color: [1, 0.72, 0.8], power: 0.7, radius: 0.12 },
  { name: 'pendant1', pos: [8.05, 1.85, 1.1], color: W, power: 1.8, radius: 0.12 },
  { name: 'pendant2', pos: [8.05, 1.85, 2.1], color: W, power: 1.8, radius: 0.12 },
  { name: 'kitchen', pos: [8.2, 2.8, 2.0], color: W, power: 10, radius: 0.7 },
];
/** Encodage : valeur stockée = racine(E / MAX). */
export const BAKE_MAX = 10;
