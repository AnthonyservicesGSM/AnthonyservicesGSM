/** Temps : tout est recalculé à partir de l'horloge réelle, jamais accumulé. */
export const DEFAULT_TARGET = '2027-01-01T00:00:00';
/** Durée de la saison (l'anneau se remplit du 1er décembre à la cible). */
export const SEASON_DAYS = 31;
const DAY = 86_400_000;

/** « AAAA-MM-JJTHH:MM » interprété dans le fuseau de l'appareil. */
export function parseTarget(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (!m) return NaN;
  const [y, mo, d, h, mi, se] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? '0'].map(Number);
  const t = new Date(y, mo - 1, d, h, mi, se);
  return t.getMonth() === mo - 1 && t.getDate() === d ? t.getTime() : NaN;
}
export function toLocalInput(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
export function seasonStart(target: number): number {
  const d = new Date(target);
  d.setDate(d.getDate() - SEASON_DAYS);
  return d.getTime();
}
/** Part de la saison écoulée, 0 à 1. */
export const seasonProgress = (now: number, target: number) => Math.min(1, Math.max(0, (now - seasonStart(target)) / (target - seasonStart(target))));
/** Jour de saison, 1 à 31 (0 avant le début, 32 une fois l'heure passée). */
export function seasonDay(now: number, target: number): number {
  if (now >= target) return SEASON_DAYS + 1;
  const start = seasonStart(target);
  return now < start ? 0 : Math.min(SEASON_DAYS, Math.floor((now - start) / DAY) + 1);
}
export type Split = { days: number; hours: number; minutes: number; seconds: number; total: number };
/** Temps restant, arrondi à la seconde supérieure : affiche 0 exactement à l'heure dite. */
export function split(now: number, target: number): Split {
  const total = Math.max(0, Math.ceil((target - now) / 1000));
  return { total, days: Math.floor(total / 86400), hours: Math.floor(total / 3600) % 24, minutes: Math.floor(total / 60) % 60, seconds: total % 60 };
}

/** Lumière du jour dehors, de 0 (nuit) à 1, selon l'heure de l'appareil. */
export function sunlight(d: Date): number {
  const h = d.getHours() + d.getMinutes() / 60, k = Math.min((h - 6.5) / 1.2, (19 - h) / 1.2);
  return Math.min(1, Math.max(0, k));
}

export class Clock {
  /** décalage du mode test ; jamais enregistré */
  offset = 0;
  now() { return Date.now() + this.offset; }
  /** fait croire qu'il est l'instant donné */
  jumpTo(ms: number) { this.offset = ms - Date.now(); }
  reset() { this.offset = 0; }
}

/* ---------------------------------------------------------------- finale */
export const FINALE = { dim: 2, fly: 8, fireworks: 32, end: 46 } as const;
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
export type FinaleState = {
  /** éclairage de la pièce, 1 = normal */
  room: number;
  /** envol des dernières décorations, 0 à 1 */
  fly: number;
  star: number;
  /** guirlandes : part allumée */
  lights: number;
  fireworks: boolean;
  title: boolean;
  running: boolean;
};
/** État du final en fonction des secondes écoulées depuis l'heure cible. */
export function finaleAt(t: number): FinaleState {
  if (t < 0) return { room: 1, fly: 0, star: 0, lights: 0.5, fireworks: false, title: false, running: false };
  const lit = FINALE.dim + FINALE.fly;
  const back = smooth((t - lit) / 3);
  return {
    room: t < lit ? 1 - 0.86 * smooth(t / FINALE.dim) : 0.14 + 0.86 * back,
    fly: Math.min(1, Math.max(0, (t - FINALE.dim) / FINALE.fly)),
    star: smooth((t - lit) / 0.9),
    lights: t < lit ? 0.5 * (1 - 0.8 * smooth(t / FINALE.dim)) : 0.1 + 0.9 * back,
    fireworks: t >= lit + 0.4 && t < lit + 0.4 + FINALE.fireworks,
    title: t >= lit + 0.4 && t < FINALE.end - 6,
    running: t < FINALE.end,
  };
}
