/** Niveaux de qualité, choix automatique et résolution dynamique. */
export type Level = 'leger' | 'moyen' | 'ultra';
export type Profile = {
  dpr: number; msaa: number; shadow: number; taps: number; bloomLevels: number;
  boughs: number; bulbs: number; snow: number; sparks: number; tex2k: boolean; cube: number;
};
export const PROFILES: Record<Level, Profile> = {
  leger: { dpr: 1, msaa: 2, shadow: 1024, taps: 4, bloomLevels: 5, boughs: 300, bulbs: 150, snow: 500, sparks: 150, tex2k: false, cube: 256 },
  moyen: { dpr: 1.5, msaa: 4, shadow: 1536, taps: 6, bloomLevels: 6, boughs: 460, bulbs: 240, snow: 1100, sparks: 210, tex2k: false, cube: 384 },
  ultra: { dpr: 2.5, msaa: 4, shadow: 2048, taps: 10, bloomLevels: 7, boughs: 640, bulbs: 320, snow: 2200, sparks: 280, tex2k: true, cube: 512 },
};
export type Device = { gpu: string; cores: number; memory: number; touch: boolean; short: number };
export function detect(d: Device): Level {
  const g = d.gpu.toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(g)) return 'leger';
  const adreno = /adreno \(tm\) (\d)(\d)\d/.exec(g);
  if (adreno) return Number(adreno[1]) >= 7 || (adreno[1] === '6' && Number(adreno[2]) >= 4) ? 'moyen' : 'leger';
  const mali = /mali-g(\d+)/.exec(g);
  if (mali) return [76, 77, 78, 710, 715, 720].includes(Number(mali[1])) || (Number(mali[1]) >= 610 && d.cores >= 8) ? 'moyen' : 'leger';
  if (/powervr|mali-t|adreno/.test(g)) return 'leger';
  if (/apple/.test(g)) return d.touch ? 'moyen' : 'ultra';
  if (d.touch) return d.cores >= 8 && d.memory >= 6 ? 'moyen' : 'leger';
  if (/nvidia|geforce|rtx|radeon rx|radeon pro|arc/.test(g)) return 'ultra';
  return d.cores >= 4 && d.memory >= 4 ? 'moyen' : 'leger';
}

/**
 * Résolution dynamique : garde l'image fluide en ajustant l'échelle de rendu.
 * Renvoie une consigne quand il faut changer quelque chose.
 */
export class Governor {
  scale = 1;
  fps = 60;
  private acc = 0;
  private n = 0;
  private good = 0;
  private low = 0;
  private skip = 2;
  readonly min: number;
  constructor(min = 0.6) { this.min = min; }
  /** dt en secondes ; 'scale' = nouvelle échelle, 'lower' = descendre d'un niveau */
  feed(dt: number): 'scale' | 'lower' | null {
    if (dt > 0.5) return null; // onglet repris, chargement
    this.acc += dt; this.n++;
    if (this.acc < 1) return null;
    this.fps = this.n / this.acc;
    this.acc = 0; this.n = 0;
    if (this.skip > 0) { this.skip--; return null; }
    if (this.fps < 48) {
      this.good = 0;
      if (this.scale > this.min + 0.001) {
        this.scale = Math.max(this.min, this.scale * (this.fps < 32 ? 0.8 : 0.9));
        this.skip = 1;
        return 'scale';
      }
      if (this.fps < 36 && ++this.low >= 3) { this.low = 0; this.reset(); return 'lower'; }
      return null;
    }
    this.low = 0;
    if (this.fps > 57 && this.scale < 1 && ++this.good >= 6) {
      this.good = 0;
      this.scale = Math.min(1, this.scale + 0.08);
      this.skip = 1;
      return 'scale';
    }
    return null;
  }
  reset() { this.scale = 1; this.skip = 3; this.acc = 0; this.n = 0; }
}
