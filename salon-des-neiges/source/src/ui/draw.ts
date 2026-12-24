/** Dessiner du bout du doigt, vu d'en haut. */
import * as THREE from 'three';
import type { Board, Pad } from '../snow/marks.ts';
import { PADS } from '../snow/marks.ts';
import type { Shot } from '../player/camera.ts';
import { el } from './ui.ts';

const PENS = [{ name: 'Fin', w: 0.06 }, { name: 'Moyen', w: 0.12 }, { name: 'Épais', w: 0.24 }];
export class Drawing {
  board: Board | null = null;
  onLeave: () => void = () => {}; onRub: (wet: boolean) => void = () => {}; onErase: (yes: () => void) => void = () => {}; onSaved: (ok: boolean) => void = () => {};
  private box = document.querySelector<HTMLElement>('#draw')!;
  private sheet = el('div', { class: 'field' });
  private pen = 1; private rub = false;
  private size = el('button', { type: 'button', 'aria-label': 'Épaisseur du trait', click: () => { this.pen = this.rub ? this.pen : (this.pen + 1) % PENS.length; this.rub = false; this.label(); } });
  private gum = el('button', { type: 'button', click: () => { this.rub = !this.rub; this.label(); } }, 'Gomme');
  private fingers = new Map<number, { x: number; z: number }>();
  private camera: THREE.PerspectiveCamera;
  private walked = 0;
  private shotId = ''; private view!: Shot;
  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera; const s = this.sheet;
    this.box.replaceChildren(s, el('div', { class: 'bar2' }, this.size, this.gum,
      el('button', { type: 'button', click: () => { const b = this.board; if (b && !b.blank) this.onErase(() => { b.clear(); }); } }, 'Effacer'),
      el('button', { type: 'button', click: () => this.keep(true) }, 'Garder'),
      el('button', { type: 'button', class: 'main', click: () => this.onLeave() }, 'Fermer')));
    s.addEventListener('pointerdown', (e) => { e.preventDefault(); s.setPointerCapture(e.pointerId); const p = this.spot(e); this.fingers.set(e.pointerId, p); this.stroke(p, p); });
    s.addEventListener('pointermove', (e) => { if (!this.fingers.has(e.pointerId)) return; const l = e.getCoalescedEvents?.() ?? []; for (const q of l.length ? l : [e]) { const a = this.fingers.get(e.pointerId)!, b = this.spot(q); this.stroke(a, b); this.fingers.set(e.pointerId, b); } });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) s.addEventListener(t, (e) => this.fingers.delete(e.pointerId));
    this.label();
  }
  private label() { this.size.textContent = PENS[this.pen].name; this.size.setAttribute('aria-pressed', String(!this.rub)); this.gum.setAttribute('aria-pressed', String(this.rub)); }
  /** le point du sol sous le doigt */
  private spot(e: PointerEvent) {
    const c = this.camera, r = this.sheet.getBoundingClientRect(), v = new THREE.Vector3(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2, 0.5).unproject(c).sub(c.position), k = -c.position.y / v.y;
    return { x: c.position.x + v.x * k, z: c.position.z + v.z * k };
  }
  private stroke(a: { x: number; z: number }, b: { x: number; z: number }) {
    if (!this.board) return; this.board.line(a, b, this.rub ? 0.34 : PENS[this.pen].w, this.rub);
    this.walked += Math.hypot(a.x - b.x, a.z - b.z); if (this.walked > 0.09) { this.walked = 0; this.onRub(this.board.pad === 'neige'); }
  }
  keep(tell: boolean) { const b = this.board; if (!b || (!tell && !b.dirty)) return; void b.save().then(() => { if (tell) this.onSaved(true); }, () => { b.dirty = true; this.onSaved(false); }); }
  /** vue de dessus : le carré tient dans l'écran, au-dessus de la barre */
  shot(): Shot {
    const id = `${this.board!.pad}-${innerWidth}-${innerHeight}-${this.camera.fov}`; if (id === this.shotId) return this.view; this.shotId = id;
    const r = PADS[this.board!.pad as Pad], x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2, c = this.camera, t = Math.tan((c.fov * Math.PI) / 360), H = innerHeight, top = 62, low = 76;
    const h = Math.max(2.16 / (t * c.aspect), (2.12 / t) * (H / (H - top - low))), dz = (((low - top) / 2) * 2 * h * t) / H;
    return (this.view = { pos: [x, h, z + dz + 0.004], look: [x, 0, z + dz] });
  }
  show(b: Board) { this.board = b; this.rub = false; this.label(); this.box.hidden = false; document.body.classList.add('drawing'); }
  hide() { if (!this.board) return; this.keep(false); this.board = null; this.fingers.clear(); this.box.hidden = true; document.body.classList.remove('drawing'); }
}
