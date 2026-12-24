/** Règles du bonhomme de neige : rouler, empiler, décorer, garder. Sans 3D, donc vérifiable. */
import { FIRS, firRadius, ROCKS, SAND, SLATE, TERRACE, YARD } from '../world/layout.ts';

export type Part = 'carrot' | 'buttons' | 'armL' | 'armR' | 'scarf' | 'hat';
export const PARTS: Part[] = ['carrot', 'buttons', 'armL', 'armR', 'scarf', 'hat'];
export type Man = { x: number; z: number; /** cap du visage */ face: number; balls: number[]; parts: Part[] };
export type Ball = { x: number; z: number; r: number; /** chemin roulé, pour l'image */ rolled: number };
/** rayon de départ, puis le plus petit et le plus grand accepté pour chaque boule */
export const START_R = 0.11, MIN = [0.36, 0.25, 0.18], MAX = [0.5, 0.36, 0.26];
const GROW = 0.062, W = YARD.walk;
const rect = (r: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number) => Math.hypot(Math.max(0, r.x0 - x, x - r.x1), Math.max(0, r.z0 - z, z - r.z1));
const num = (v: unknown, a: number, b: number) => (typeof v === 'number' && v >= a && v <= b ? v : null);

/** Pourquoi on ne peut pas commencer ici ; null : tout va bien. */
export function badBase(x: number, z: number, r: number): string | null {
  if (FIRS.some((f) => Math.hypot(f.x - x, f.z - z) < firRadius(f.h) + r + 0.7) || ROCKS.some((f) => Math.hypot(f.x - x, f.z - z) < f.r + r + 0.7)) return 'Trop près d’un arbre';
  if (rect(TERRACE, x, z) < r + 0.9) return 'Trop près de la terrasse';
  if (rect(SAND, x, z) < r + 0.3 || rect(SLATE, x, z) < r + 0.3) return 'Pas sur le carré à dessin';
  if (x < W.x0 + 1.2 || x > W.x1 - 1.2 || z < W.z0 + 1.2) return 'Trop près de la clôture';
  return null;
}
export function sanitizeMan(v: unknown): Man | null {
  const o = (v ?? {}) as Partial<Man>, x = num(o.x, W.x0, W.x1), z = num(o.z, W.z0, W.z1);
  if (x === null || z === null || !Array.isArray(o.balls)) return null;
  const balls = o.balls.slice(0, 3).filter((r, i) => num(r, MIN[i] - 0.01, MAX[i] + 0.01) !== null);
  if (!balls.length || balls.length !== Math.min(3, o.balls.length) || badBase(x, z, balls[0])) return null;
  return { x, z, face: num(o.face, -7, 7) ?? 0, balls, parts: balls.length === 3 && Array.isArray(o.parts) ? PARTS.filter((p) => o.parts!.includes(p)) : [] };
}

export class SnowState {
  man: Man | null = null;
  roll: Ball | null = null;
  onSave: () => void = () => {};
  /** numéro de la boule en cours : 0 en bas, 2 en haut */
  get step() { return this.man?.balls.length ?? 0; }
  /** la plus grosse boule permise à cet étage */
  get limit() { const b = this.man?.balls; return b?.length ? Math.min(MAX[b.length] ?? 0, b[b.length - 1] * 0.82) : MAX[0]; }
  get least() { return Math.min(MIN[this.step] ?? 0, this.limit); }
  start(x: number, z: number) { if (this.roll || this.step > 2) return false; this.roll = { x, z, r: START_R, rolled: 0 }; return true; }
  drop() { this.roll = null; }
  /** pousse la boule vers un point devant le joueur ; renvoie de combien le joueur doit reculer */
  push(to: { x: number; z: number }, you: { x: number; z: number }, snow: boolean) {
    const b = this.roll; if (!b) return null;
    const ox = b.x, oz = b.z; b.x = to.x; b.z = to.z;
    for (let k = 0; k < 2; k++) {
      const round = [...FIRS.map((f) => ({ x: f.x, z: f.z, r: firRadius(f.h) })), ...ROCKS, ...(this.man ? [{ x: this.man.x, z: this.man.z, r: this.man.balls[0] }] : [])];
      for (const f of round) { const d = Math.hypot(b.x - f.x, b.z - f.z), m = f.r + b.r; if (d < m) { const u = Math.max(d, 0.001); b.x = f.x + ((b.x - f.x) / u) * m; b.z = f.z + ((b.z - f.z) / u) * m; } }
      b.x = Math.min(W.x1 - b.r, Math.max(W.x0 + b.r, b.x)); b.z = Math.min(TERRACE.z0 - b.r - 0.1, Math.max(W.z0 + b.r, b.z));
    }
    const moved = Math.hypot(b.x - ox, b.z - oz); b.rolled += moved;
    if (snow) b.r = Math.min(this.limit, b.r + Math.min(moved, 0.25) * GROW);
    const dx = you.x - b.x, dz = you.z - b.z, d = Math.hypot(dx, dz), need = 0.3 + b.r * 0.9;
    return d < need && d > 0.001 ? { x: (dx / d) * (need - d), z: (dz / d) * (need - d) } : null;
  }
  /** la pose est-elle bonne ? null : oui, sinon la raison */
  trouble(): string | null {
    const b = this.roll, m = this.man; if (!b) return null;
    if (b.r < this.least - 0.001) return 'Roulez-la encore un peu';
    if (!m) return badBase(b.x, b.z, b.r);
    return Math.hypot(b.x - m.x, b.z - m.z) > m.balls[0] + b.r + 0.55 ? 'Approchez-la du bonhomme' : null;
  }
  /** pose la boule ; you : où se tient le joueur, le visage le regardera */
  place(you: { x: number; z: number }) {
    const b = this.roll; if (!b || this.trouble()) return false;
    if (!this.man) this.man = { x: b.x, z: b.z, face: Math.atan2(you.x - b.x, you.z - b.z), balls: [b.r], parts: [] };
    else { this.man.balls.push(b.r); this.man.face = Math.atan2(you.x - this.man.x, you.z - this.man.z); }
    this.roll = null; this.onSave(); return true;
  }
  /** où irait cette décoration, vue d'où se tient le joueur */
  aim(what: 'carrot' | 'buttons' | 'branch' | 'scarf' | 'hat', you: { x: number; z: number }): { part: Part; bad: string | null } | null {
    const m = this.man; if (!m) return null;
    const a = Math.atan2(you.x - m.x, you.z - m.z) - m.face, side = Math.atan2(Math.sin(a), Math.cos(a));
    const part: Part = what === 'branch' ? (side >= 0 ? 'armL' : 'armR') : what;
    if (m.balls.length < 3) return { part, bad: 'Il faut trois boules d’abord' };
    if (m.parts.includes(part)) return { part, bad: what === 'branch' ? 'Ce bras est mis : de l’autre côté' : 'Il en a déjà' };
    if ((what === 'carrot' || what === 'buttons') && Math.abs(side) > 1.15) return { part, bad: 'Passez devant lui' };
    if (what === 'branch' && (Math.abs(side) < 0.3 || Math.abs(side) > 2.7)) return { part, bad: 'Mettez-vous sur le côté' };
    return { part, bad: null };
  }
  add(p: Part) { const m = this.man; if (!m || m.balls.length < 3 || m.parts.includes(p)) return false; m.parts.push(p); this.onSave(); return true; }
  get done() { return !!this.man && this.man.parts.length === PARTS.length; }
  clear() { this.man = null; this.roll = null; this.onSave(); }
}
