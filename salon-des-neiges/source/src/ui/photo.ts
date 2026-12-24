/** Mode photo : caméra libre, pose, cadre, filtre, puis partage ou téléchargement. */
import * as THREE from 'three';
import type { Physics } from '../core/physics.ts';
import type { FollowCamera, Shot } from '../player/camera.ts';
import { STANCES, type Stance } from '../player/avatar.ts';
import { FILTERS, type Filter } from '../world/look.ts';
import { frameIn, photoName, photoSize, type Rect } from './frame.ts';
import { ICONS } from './icons.ts';
import { el } from './ui.ts';

const NAMES: Record<Filter, string> = { aucun: 'Naturel', anime: 'Anime net', fete: 'Fête', neige: 'Neige' };
const POSE: Record<Stance, string> = { libre: 'Libre', coucou: 'Coucou', joie: 'Youpi', hanches: 'Fière allure', coeur: 'Merci', bras: 'Bras croisés', penser: 'Pensif' };
const svg = (h: string) => { const t = document.createElement('template'); t.innerHTML = h; return t.content.firstElementChild!; };
export class PhotoMode {
  open = false;
  filter: Filter = 'aucun'; stance: Stance = 'libre'; tall = innerHeight > innerWidth; big = false;
  /** l'appareil supporte-t-il la très grande image ? */
  roomy = () => false;
  onChange: () => void = () => {}; onLeave: () => void = () => {}; onTrouble: (t: string) => void = () => {};
  shoot: (w: number, h: number) => Promise<Blob> = () => Promise.reject(new Error('pas prêt'));
  readonly shot: Shot = { pos: [0, 2, 0], look: [0, 1, 0] };
  frame: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private box = document.querySelector<HTMLElement>('#photo')!;
  private field = el('div', { class: 'field' }); private edge = el('div', { class: 'frame' }); private side = el('div', { class: 'side' });
  private filters = el('div', { class: 'chips', role: 'group', 'aria-label': 'Filtre' }); private poses = el('div', { class: 'chips', role: 'group', 'aria-label': 'Pose' });
  private shape = el('button', { type: 'button', class: 'round', click: () => { this.tall = !this.tall; this.draw(); } });
  private size = el('button', { type: 'button', class: 'round', 'aria-label': 'Taille de la photo', click: () => { this.big = !this.big; this.draw(); } });
  private button = el('button', { type: 'button', class: 'snap', 'aria-label': 'Prendre la photo', click: () => void this.snap() });
  private result = el('div', { class: 'result', hidden: true });
  private fingers = new Map<number, { x: number; y: number }>();
  private yaw = 0; private pitch = 0.1; private dist = 3; private slide = new THREE.Vector3(); private center = new THREE.Vector3();
  private camera: FollowCamera;
  private url = '';
  constructor(camera: FollowCamera) {
    this.camera = camera; const f = this.field, close = el('button', { type: 'button', class: 'tool close', 'aria-label': 'Fermer les photos', click: () => this.onLeave() }, svg(ICONS.x));
    this.side.append(this.filters, this.poses, el('div', { class: 'row' }, this.shape, this.button, this.size));
    this.box.replaceChildren(f, this.edge, close, this.side, this.result);
    f.addEventListener('pointerdown', (e) => { e.preventDefault(); f.setPointerCapture(e.pointerId); this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
    f.addEventListener('pointermove', (e) => {
      const a = this.fingers.get(e.pointerId); if (!a) return; const dx = e.clientX - a.x, dy = e.clientY - a.y, o = [...this.fingers].find(([k]) => k !== e.pointerId)?.[1];
      if (o) { const was = Math.hypot(a.x - o.x, a.y - o.y), is = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (was > 20) this.zoom(was / Math.max(is, 20)); this.move(dx / 2, dy / 2); }
      else if (e.buttons & 2 || e.shiftKey) this.move(dx, dy); else { this.yaw -= dx * 0.0056; this.pitch = Math.min(1.35, Math.max(-0.35, this.pitch + dy * 0.0046)); }
      a.x = e.clientX; a.y = e.clientY;
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) f.addEventListener(t, (e) => this.fingers.delete(e.pointerId));
    f.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
    f.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  zoom(k: number) { this.dist = Math.min(9, Math.max(0.7, this.dist * k)); }
  /** déplace le cadre, à deux doigts ou avec Maj */
  move(dx: number, dy: number) {
    const k = (this.dist * 2 * Math.tan((this.camera.camera.fov * Math.PI) / 360)) / innerHeight, r = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.slide.addScaledVector(r, -dx * k); this.slide.y += dy * k; this.slide.y = Math.min(1.6, Math.max(-1.1, this.slide.y)); const h = Math.hypot(this.slide.x, this.slide.z); if (h > 3) { this.slide.x *= 3 / h; this.slide.z *= 3 / h; }
  }
  start(yaw: number) { this.open = true; this.yaw = yaw; this.pitch = 0.1; this.dist = 2.9; this.slide.set(0, 0, 0); this.stance = 'libre'; this.box.hidden = false; document.body.classList.add('photo'); this.draw(); }
  stop() { if (!this.open) return; this.open = false; this.box.hidden = true; this.again(); document.body.classList.remove('photo'); this.fingers.clear(); this.onChange(); }
  private again() { this.result.hidden = true; this.result.replaceChildren(); if (this.url) URL.revokeObjectURL(this.url); this.url = ''; }
  /** Échap : l'image d'abord, puis le mode photo */
  back() { if (!this.result.hidden) this.again(); else this.onLeave(); }
  private chips<T extends string>(box: HTMLElement, list: readonly T[], names: Record<T, string>, on: T, set: (v: T) => void) {
    const x = box.scrollLeft; box.replaceChildren(...list.map((v) => el('button', { type: 'button', 'aria-pressed': String(v === on), click: () => { set(v); this.draw(); } }, names[v]))); box.scrollLeft = x;
  }
  draw() {
    if (!this.open) return;
    if (!this.roomy()) this.big = false;
    this.chips(this.filters, FILTERS, NAMES, this.filter, (v) => { this.filter = v; }); this.chips(this.poses, STANCES, POSE, this.stance, (v) => { this.stance = v; });
    this.shape.textContent = this.tall ? '9:16' : '16:9'; this.shape.setAttribute('aria-label', this.tall ? 'Format portrait : passer en paysage' : 'Format paysage : passer en portrait');
    this.size.textContent = this.big ? '4K' : 'HD'; this.size.style.visibility = this.roomy() ? '' : 'hidden';
    const s = this.side.getBoundingClientRect(), wide = innerWidth > innerHeight, g = 12, f = (this.frame = frameIn(wide ? { x: g, y: g, w: s.left - 2 * g, h: innerHeight - 2 * g } : { x: g, y: 62, w: innerWidth - 2 * g, h: s.top - 62 - g }, this.tall));
    Object.assign(this.edge.style, { left: `${f.x}px`, top: `${f.y}px`, width: `${f.w}px`, height: `${f.h}px` });
    this.onChange();
  }
  /** place la caméra autour du personnage, jamais dans un mur */
  update(p: { x: number; y: number; z: number }, physics: Physics) {
    const c = this.center.set(p.x + this.slide.x, p.y + 1.1 + this.slide.y, p.z + this.slide.z), from = new THREE.Vector3(p.x, p.y + 1.1, p.z), off = c.clone().sub(from), l = off.length();
    if (l > 0.02) { off.divideScalar(l); c.copy(from).addScaledVector(off, Math.min(l, physics.sight(from, off, l))); }
    const b = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)), d = physics.sight(c, b, this.dist);
    c.toArray(this.shot.look); c.addScaledVector(b, d).toArray(this.shot.pos);
  }
  private async snap() {
    if (this.button.disabled) return; this.button.disabled = true;
    const { w, h } = photoSize(this.tall, this.big), flash = this.edge; flash.classList.add('flash'); setTimeout(() => flash.classList.remove('flash'), 420);
    try {
      const blob = await this.shoot(w, h); if (!this.open) return;
      this.again(); this.url = URL.createObjectURL(blob); const name = photoName(new Date()), file = new File([blob], name, { type: 'image/jpeg' }), can = navigator.canShare?.({ files: [file] }) ?? false;
      const save = el('a', { href: this.url, download: name, class: can ? '' : 'main' }, 'Télécharger');
      this.result.replaceChildren(el('img', { src: this.url, alt: 'Votre photo' }), el('div', { class: 'row' }, ...(can ? [el('button', { type: 'button', class: 'main', click: () => void navigator.share({ files: [file] }).catch((e: Error) => { if (e.name !== 'AbortError') this.onTrouble('Partage impossible : téléchargez'); }) }, 'Partager')] : []), save, el('button', { type: 'button', click: () => this.again() }, 'Une autre')));
      this.result.hidden = false;
    } catch { this.onTrouble(this.big ? 'Trop grand : essayez en HD' : 'Photo impossible, réessayez'); } finally { this.button.disabled = false; }
  }
}
