/** La vie des personnages : ils respirent, regardent, s'étirent, frissonnent. Aucun geste pendant qu'on joue. */
export type Habit = 'etirer' | 'regarder' | 'frotter' | 'admirer' | 'cheveux' | 'bailler' | 'frisson' | 'chauffer' | 'chat' | 'neige';
/** ce que le personnage perçoit autour de lui */
export type Sense = { /** rien d'autre en cours : ni marche, ni objet, ni écriture */ calm: boolean; cold: boolean; fire: boolean; cat: boolean; snow: boolean; tree: boolean };
const LONG: Record<Habit, number> = { etirer: 4, regarder: 4.4, frotter: 3.2, admirer: 4.6, cheveux: 2.8, bailler: 3.4, frisson: 4.2, chauffer: 5.5, chat: 3, neige: 4.6 };
export const COMMON: Habit[] = ['etirer', 'regarder', 'frotter', 'cheveux', 'bailler'];

/** Choisit le prochain geste : toutes les 6 à 15 s, jamais deux fois le même de suite. */
export class Moods {
  now: Habit | null = null;
  /** avancement du geste, 0 à 1 */
  u = 0;
  private last: Habit | null = null;
  private wait = 7;
  private seen = '';
  private react = false;
  private rnd: () => number;
  constructor(rnd: () => number = Math.random) { this.rnd = rnd; }
  /** ce qui se passe autour passe avant les gestes au hasard */
  private context(s: Sense): Habit[] { return s.cold ? ['frisson', 'frotter'] : [...(s.fire ? ['chauffer' as const] : []), ...(s.cat ? ['chat' as const] : []), ...(s.snow ? ['neige' as const] : []), ...(s.tree ? ['admirer' as const] : [])]; }
  start(h: Habit) { this.now = this.last = h; this.u = 0; }
  update(dt: number, s: Sense) {
    if (!s.calm) { this.now = null; this.wait = Math.max(this.wait, 2.5); this.seen = ''; return; }
    if (this.now) { if ((this.u += dt / LONG[this.now]) >= 1) { this.now = null; this.wait = s.cold ? 1.5 + this.rnd() * 2 : 6 + this.rnd() * 9; } return; }
    const near = this.context(s), key = near.join();
    // quelque chose de nouveau tout près : on réagit vite
    if (key !== this.seen) { this.seen = key; if (near.length) { this.wait = Math.min(this.wait, 1.4 + this.rnd()); this.react = true; } }
    if ((this.wait -= dt) > 0) return;
    const pool = (near.length && (s.cold || this.react || this.rnd() < 0.7) && near.some((h) => h !== this.last) ? near : [...COMMON, ...near]).filter((h) => h !== this.last);
    this.react = false;
    this.start(pool[Math.floor(this.rnd() * pool.length)]);
  }
}
