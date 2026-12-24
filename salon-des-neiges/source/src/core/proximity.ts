/** Interactions : règles d'ouverture et de fermeture des panneaux. Sans 3D ni DOM. */
export type Key = 'cross' | 'square' | 'circle' | 'triangle';
/** `short` : le mot écrit dans le bouton rond, 9 lettres au plus */
export type Action = { key: Key; label: string; short: string; run: () => void };
export type TipIcon = 'card' | 'tree' | 'train' | 'sofa' | 'fire' | 'insta' | 'bowl' | 'snow' | 'pen' | 'cup' | 'box' | 'info' | 'warn' | 'check' | 'note' | 'camera';
export type PanelView = {
  /** change quand le contenu change */
  key: string;
  icon: TipIcon;
  /** le message, sur une seule ligne : 34 lettres au plus, sauf un vœu, qui peut être coupé */
  tip: string;
  /** couleur de l'icône, pour une carte */
  color?: string;
  actions: Action[];
};
export type Interactable = {
  id: string;
  name: string;
  /** distance horizontale entre le joueur et l'objet */
  distance: (x: number, z: number) => number;
  /** point visé, pour savoir si on le regarde */
  target: (x: number, z: number) => { x: number; z: number };
  panel: () => PanelView;
  /** distances propres à cet objet, sinon OPEN_AT et CLOSE_AT */
  open?: number;
  close?: number;
  /** passe devant les autres quand on hésite */
  bonus?: number;
};
export const OPEN_AT = 1.2;
export const CLOSE_AT = 1.7;
const LOOK = 0.35; // cosinus de l'angle maximal
const SWITCH_AFTER = 0.35;

export class Proximity {
  current: Interactable | null = null;
  private items: Interactable[] = [];
  private muted = new Set<string>();
  private rival: { id: string; t: number } | null = null;
  add(i: Interactable) { this.items.push(i); }

  /**
   * (x,z) joueur, (fx,fz) direction du regard normalisée.
   * locked : le visiteur est en train d'écrire, on ne change pas de panneau.
   */
  update(dt: number, x: number, z: number, fx: number, fz: number, locked = false) {
    for (const id of this.muted) {
      const it = this.items.find((i) => i.id === id);
      if (!it || it.distance(x, z) > (it.close ?? CLOSE_AT)) this.muted.delete(id);
    }
    if (this.current && this.current.distance(x, z) > (this.current.close ?? CLOSE_AT)) { this.current = null; this.rival = null; }
    let best: Interactable | null = null, score = -Infinity;
    for (const it of this.items) {
      const d = it.distance(x, z);
      if (d >= (it.open ?? OPEN_AT) || this.muted.has(it.id)) continue;
      const t = it.target(x, z);
      const l = Math.hypot(t.x - x, t.z - z);
      const look = l < 0.05 ? 1 : ((t.x - x) * fx + (t.z - z) * fz) / l;
      if (look < LOOK) continue;
      const s = look - d * 0.45 + (it.bonus ?? 0);
      if (s > score) { score = s; best = it; }
    }
    if (locked || !best || best === this.current) { this.rival = null; return this.current; }
    if (!this.current) { this.current = best; return best; }
    if (this.rival?.id !== best.id) this.rival = { id: best.id, t: 0 };
    this.rival.t += dt;
    if (this.rival.t > SWITCH_AFTER) { this.current = best; this.rival = null; }
    return this.current;
  }
  /** La croix : fermé jusqu'à ce qu'on s'éloigne vraiment. */
  dismiss() {
    if (this.current) this.muted.add(this.current.id);
    this.current = null;
    this.rival = null;
  }
}
