/** Météo du jardin : quatre temps, passages en 20 secondes, neige et flaques qui montent ou descendent. Sans 3D. */
export type Kind = 'neige' | 'soleil' | 'pluie' | 'fonte';
export const KINDS: Kind[] = ['neige', 'soleil', 'pluie', 'fonte'];
export const WEATHER_NAMES: Record<Kind, string> = { neige: 'Neige', soleil: 'Soleil', pluie: 'Pluie', fonte: 'Fonte' };
type Sky = { flakes: number; sun: number; rain: number; grey: number };
const SKY: Record<Kind, Sky> = {
  neige: { flakes: 1, sun: 0, rain: 0, grey: 0.5 }, soleil: { flakes: 0, sun: 1, rain: 0, grey: 0 },
  pluie: { flakes: 0, sun: 0, rain: 1, grey: 1 }, fonte: { flakes: 0, sun: 0.75, rain: 0, grey: 0.12 },
};
/** neige au sol et flaques vers lesquelles chaque temps mène, et durée du trajet complet (s) */
const GROUND: Record<Kind, { cover: number; wet: number; slow: number }> = {
  neige: { cover: 1, wet: 0, slow: 80 }, soleil: { cover: 0.8, wet: 0, slow: 240 }, pluie: { cover: 0.42, wet: 1, slow: 140 }, fonte: { cover: 0.12, wet: 0.65, slow: 90 },
};
/** ce qui peut suivre : jamais deux fois le même temps, et une suite qui se tient */
const NEXT: Record<Kind, Kind[]> = { neige: ['soleil', 'soleil', 'fonte', 'pluie'], soleil: ['neige', 'neige', 'fonte', 'pluie'], pluie: ['neige', 'neige', 'soleil'], fonte: ['neige', 'neige', 'pluie'] };
export const TRANSITION = 20, STAY: [number, number] = [300, 600];
const smooth = (t: number) => t * t * (3 - 2 * t);

export class Weather {
  kind: Kind = 'neige';
  /** faux : le visiteur a choisi, le temps ne change plus tout seul */
  auto = true;
  flakes = 1; sun = 0; rain = 0; grey = 0.5;
  /** neige au sol et flaques, de 0 à 1 */
  cover = 0.9; wet = 0;
  onChange: (k: Kind) => void = () => {};
  private from: Sky = SKY.neige;
  private t = 1;
  private left: number;
  private rnd: () => number;
  constructor(rnd: () => number = Math.random) { this.rnd = rnd; this.left = this.stay(); }
  private stay() { return STAY[0] + this.rnd() * (STAY[1] - STAY[0]); }
  /** secondes avant le prochain changement automatique */
  get next() { return this.auto ? this.left : Infinity; }
  /** choix du visiteur : un temps précis, ou « auto » */
  choose(k: Kind | 'auto') {
    if (k === 'auto') { if (!this.auto) { this.auto = true; this.left = this.stay(); } return; }
    this.auto = false;
    this.turn(k);
  }
  /** démarre un passage de 20 secondes ; repart de l'état actuel, même au milieu d'un autre passage */
  turn(k: Kind) {
    if (k === this.kind) return;
    this.from = { flakes: this.flakes, sun: this.sun, rain: this.rain, grey: this.grey };
    this.kind = k; this.t = 0;
    this.onChange(k);
  }
  update(dt: number) {
    if (this.auto && (this.left -= dt) <= 0) { const l = NEXT[this.kind]; this.left = this.stay(); this.turn(l[Math.floor(this.rnd() * l.length) % l.length]); }
    this.t = Math.min(1, this.t + dt / TRANSITION);
    const k = smooth(this.t), to = SKY[this.kind];
    for (const n of ['flakes', 'sun', 'rain', 'grey'] as const) this[n] = this.from[n] + (to[n] - this.from[n]) * k;
    const g = GROUND[this.kind], go = (v: number, w: number, s: number) => v + Math.sign(w - v) * Math.min(Math.abs(w - v), (dt / s) * k);
    this.cover = go(this.cover, g.cover, g.slow); this.wet = go(this.wet, g.wet, 35);
  }
}
