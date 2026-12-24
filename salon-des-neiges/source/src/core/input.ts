/** Commandes : tactile, clavier + souris, manette, réunies en une seule interface. */
import type { Key } from './proximity.ts';

const CODES: Record<string, Key> = { Space: 'cross', Enter: 'cross', KeyE: 'square', KeyF: 'square', Escape: 'circle', Backspace: 'circle', KeyI: 'triangle', Tab: 'triangle' };
const PAD: Key[] = ['cross', 'circle', 'square', 'triangle'];
export class Input {
  /** x : droite, y : avant ; longueur 0 à 1 */
  move = { x: 0, y: 0 };
  run = false;
  touch = false;
  sensitivity = 1;
  /** faux tant qu'un champ de texte ou l'écran d'accueil est actif */
  enabled = false;
  /** au piano : les lettres sont des notes */
  piano = false;
  onKey: (k: Key) => void = () => {};
  onLook: (dx: number, dy: number) => void = () => {};
  onMode: (touch: boolean) => void = () => {};
  /** navigation à la manette dans un panneau : -1 / +1 */
  onNav: (d: number) => void = () => {};
  onStart: () => void = () => {};
  onGesture: () => void = () => {};
  private keys = new Set<string>();
  private stick = { x: 0, y: 0 };
  private held = new Set<Key>();
  private padPrev: boolean[] = [];

  constructor(surface: HTMLElement, ui: { stick: HTMLElement; knob: HTMLElement; pads: Record<Key, HTMLElement> }) {
    const typing = (e: Event) => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? '');
    // on commence à écrire : plus aucune touche ne fait marcher le personnage, même restée enfoncée
    window.addEventListener('focusin', (e) => { if (typing(e)) { this.keys.clear(); this.held.clear(); } });
    const gesture = () => this.onGesture();
    for (const t of ['pointerdown', 'keydown', 'touchend'] as const) window.addEventListener(t, gesture, { passive: true });
    window.addEventListener('keydown', (e) => {
      if (typing(e)) { if (e.code === 'Escape' && this.enabled) { (e.target as HTMLElement).blur(); this.onKey('circle'); } return; }
      // Cmd+C, Ctrl+R… : raccourcis du navigateur (sur Mac, le relâchement de la lettre n'est jamais signalé)
      if (!this.enabled || this.piano || e.metaKey || e.ctrlKey || e.altKey) return;
      this.setMode(false);
      const k = CODES[e.code], onButton = (e.target as HTMLElement)?.closest?.('button, a, label');
      // Entrée, Espace et Tab gardent leur rôle normal dans un panneau
      if (k && !(onButton && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Tab')) && !(e.code === 'Tab' && document.querySelector('.panel:not([hidden])'))) {
        e.preventDefault();
        if (!e.repeat) this.onKey(k);
      }
      if (e.code.startsWith('Arrow')) e.preventDefault();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.held.clear(); });

    // rotation : doigt ou souris sur la scène
    const drags = new Map<number, { x: number; y: number }>();
    surface.addEventListener('pointerdown', (e) => {
      this.setMode(e.pointerType === 'touch');
      if (!this.enabled) return;
      (document.activeElement as HTMLElement | null)?.blur?.();
      drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
      surface.setPointerCapture(e.pointerId);
    });
    surface.addEventListener('pointermove', (e) => {
      const d = drags.get(e.pointerId);
      if (!d) return;
      const k = (e.pointerType === 'touch' ? 0.0056 : 0.0042) * this.sensitivity;
      this.onLook((e.clientX - d.x) * k, (e.clientY - d.y) * k);
      d.x = e.clientX; d.y = e.clientY;
    });
    for (const t of ['pointerup', 'pointercancel'] as const) surface.addEventListener(t, (e) => drags.delete(e.pointerId));
    surface.addEventListener('contextmenu', (e) => e.preventDefault());

    // joystick : le centre se pose sous le doigt
    let id = -1, cx = 0, cy = 0;
    const R = 46;
    const at = (e: PointerEvent) => {
      const dx = e.clientX - cx, dy = e.clientY - cy, l = Math.hypot(dx, dy), k = l > R ? R / l : 1;
      const v = Math.min(1, l / R), dead = v < 0.14 ? 0 : (v - 0.14) / 0.86;
      this.stick.x = l ? (dx / l) * dead : 0; this.stick.y = l ? (-dy / l) * dead : 0;
      ui.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    };
    ui.stick.addEventListener('pointerdown', (e) => {
      if (id !== -1) return;
      this.setMode(e.pointerType === 'touch');
      id = e.pointerId; ui.stick.setPointerCapture(id);
      const r = ui.stick.getBoundingClientRect();
      cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      at(e);
    });
    ui.stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) at(e); });
    const end = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; this.stick = { x: 0, y: 0 }; ui.knob.style.transform = ''; };
    ui.stick.addEventListener('pointerup', end); ui.stick.addEventListener('pointercancel', end); ui.stick.addEventListener('lostpointercapture', end);
    for (const k of Object.keys(ui.pads) as Key[]) {
      const b = ui.pads[k];
      let down = 0;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on'); down = performance.now();
        if (k === 'circle') this.held.add(k);
        navigator.vibrate?.(8);
      });
      const up = () => {
        if (!down) return;
        b.classList.remove('on'); this.held.delete(k);
        // Rond : appui bref = annuler, maintenu = courir
        // les autres agissent au relâchement : c'est le seul moment où un téléphone autorise un nouvel onglet
        if (k !== 'circle' || performance.now() - down < 260) this.onKey(k);
        down = 0;
      };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', () => { b.classList.remove('on'); this.held.delete(k); down = 0; });
      // activation au clavier ou par un lecteur d'écran
      b.addEventListener('click', (e) => { if (e.detail === 0) this.onKey(k); });
    }
    this.setMode(matchMedia('(pointer: coarse)').matches, true);
  }
  private setMode(t: boolean, force = false) { if (t !== this.touch || force) { this.touch = t; this.onMode(t); } }

  private circleAt = 0;
  update(dt: number) {
    let x = this.stick.x, y = this.stick.y;
    const k = (...c: string[]) => (c.some((q) => this.keys.has(q)) ? 1 : 0);
    if (this.enabled) {
      // codes de position : ZQSD (AZERTY) et WASD (QWERTY) sont les mêmes touches
      x += k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
      y += k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown');
    }
    this.run = this.held.has('circle') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const gp = navigator.getGamepads?.().find((g) => g?.connected && g.mapping === 'standard');
    if (gp) {
      const dz = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
      const now = gp.buttons.map((b) => b.pressed);
      const hit = (i: number) => now[i] && !this.padPrev[i];
      if (now.some(Boolean) || Math.abs(dz(gp.axes[0])) + Math.abs(dz(gp.axes[1])) > 0.3) this.setMode(false);
      if (this.enabled) {
        x += dz(gp.axes[0]); y -= dz(gp.axes[1]);
        this.onLook(dz(gp.axes[2] ?? 0) * dt * 2.6 * this.sensitivity, dz(gp.axes[3] ?? 0) * dt * 1.8 * this.sensitivity);
        PAD.forEach((q, i) => { if (q !== 'circle' && hit(i)) this.onKey(q); });
        if (hit(1)) this.circleAt = performance.now();
        if (now[1]) this.run = true;
        if (!now[1] && this.padPrev[1] && performance.now() - this.circleAt < 260) this.onKey('circle');
        if (hit(12) || hit(14)) this.onNav(-1);
        if (hit(13) || hit(15)) this.onNav(1);
        if (hit(9)) this.onStart();
      }
      this.padPrev = now;
    }
    const l = Math.hypot(x, y);
    this.move = l > 1 ? { x: x / l, y: y / l } : { x, y };
  }
}
