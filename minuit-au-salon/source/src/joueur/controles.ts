import { borner } from '../noyau/outils';

export type Bouton = 'croix' | 'carre' | 'rond' | 'triangle';
export type Mode = 'tactile' | 'clavier' | 'manette';
const TOUCHES: Record<string, Bouton> = { Enter: 'croix', Space: 'croix', KeyE: 'carre', Escape: 'rond', KeyC: 'rond', Tab: 'triangle', KeyI: 'triangle' };
const MANETTE: Bouton[] = ['croix', 'rond', 'carre', 'triangle'];

/** Entrées unifiées : tactile, clavier + souris, manette. Détection automatique du dernier utilisé. */
export class Controles {
  /** déplacement voulu, x = droite, y = avant, longueur ≤ 1 */
  readonly axe = { x: 0, y: 0 };
  /** rotation de caméra accumulée depuis la dernière lecture */
  private dx = 0;
  private dy = 0;
  course = false;
  mode: Mode;
  sensibilite = 1;
  bloque = true;
  surBouton: (b: Bouton) => void = () => {};
  surMode: (m: Mode) => void = () => {};
  private touches = new Set<string>();
  private stick = { id: -1, x: 0, y: 0, cx: 0, cy: 0 };
  private doigts = new Map<number, { x: number; y: number }>();
  private rond = 0;
  private rondTactile = false;
  private avant: boolean[] = [];

  constructor(private zone: HTMLElement, private base: HTMLElement, private pouce: HTMLElement, boutons: HTMLElement) {
    this.mode = matchMedia('(pointer: coarse)').matches ? 'tactile' : 'clavier';
    this.clavier();
    this.pointeurs();
    this.losange(boutons);
    addEventListener('blur', () => this.relacher());
    document.addEventListener('visibilitychange', () => document.hidden && this.relacher());
  }
  private passer(m: Mode): void {
    if (m === this.mode) return;
    this.mode = m;
    this.surMode(m);
  }
  relacher(): void {
    this.touches.clear();
    this.doigts.clear();
    this.finStick();
    this.course = this.rondTactile = false;
  }
  private saisie(e: Event): boolean {
    const t = e.target as HTMLElement | null;
    return !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
  }
  private clavier(): void {
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code !== 'Escape' && this.saisie(e)) return;
      this.passer('clavier');
      const b = TOUCHES[e.code];
      // un bouton d'interface qui a le focus garde Entrée et Espace
      const surBouton = (e.target as HTMLElement | null)?.closest?.('button, a, summary');
      if (b && !(surBouton && (e.code === 'Enter' || e.code === 'Space' || e.code === 'Tab')) && !(this.bloque && e.code === 'Tab')) {
        if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
        if (!e.repeat) this.surBouton(b);
      }
      if (/^Arrow/.test(e.code) && !this.bloque) e.preventDefault();
      this.touches.add(e.code);
    });
    addEventListener('keyup', (e) => this.touches.delete(e.code));
  }
  private pointeurs(): void {
    const z = this.zone;
    z.addEventListener('pointerdown', (e) => {
      if (this.bloque) return;
      this.passer(e.pointerType === 'mouse' ? 'clavier' : 'tactile');
      (document.activeElement as HTMLElement | null)?.blur?.();
      try {
        z.setPointerCapture(e.pointerId);
      } catch {
        /* pointeur déjà relâché */
      }
      const r = this.base.getBoundingClientRect();
      const m = 34; // zone d'accueil élargie autour du joystick
      if (e.pointerType !== 'mouse' && this.stick.id < 0 && e.clientX < r.right + m && e.clientY > r.top - m) {
        this.stick = { id: e.pointerId, x: 0, y: 0, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
        this.bouger(e);
      } else this.doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    z.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stick.id) return this.bouger(e);
      const d = this.doigts.get(e.pointerId);
      if (!d) return;
      const k = (e.pointerType === 'mouse' ? 0.0042 : 0.0062) * this.sensibilite;
      this.dx += (e.clientX - d.x) * k;
      this.dy += (e.clientY - d.y) * k;
      d.x = e.clientX;
      d.y = e.clientY;
    });
    const fin = (e: PointerEvent) => {
      if (e.pointerId === this.stick.id) this.finStick();
      this.doigts.delete(e.pointerId);
    };
    z.addEventListener('pointerup', fin);
    z.addEventListener('pointercancel', fin);
    z.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  private bouger(e: PointerEvent): void {
    const R = this.base.clientWidth * 0.36;
    const x = e.clientX - this.stick.cx, y = e.clientY - this.stick.cy, d = Math.hypot(x, y) || 1, k = Math.min(1, R / d);
    this.stick.x = (x * k) / R;
    this.stick.y = (y * k) / R;
    this.pouce.style.transform = `translate(${x * k}px, ${y * k}px)`;
  }
  private finStick(): void {
    this.stick = { id: -1, x: 0, y: 0, cx: 0, cy: 0 };
    this.pouce.style.transform = '';
  }
  private losange(boite: HTMLElement): void {
    boite.querySelectorAll<HTMLButtonElement>('button[data-b]').forEach((b) => {
      const nom = b.dataset.b as Bouton;
      let t0 = 0;
      b.addEventListener('pointerdown', (e) => {
        this.passer(e.pointerType === 'mouse' ? 'clavier' : 'tactile');
        t0 = performance.now();
        b.classList.add('appui');
        if (nom === 'rond') this.rondTactile = true;
      });
      const fin = (e: PointerEvent) => {
        if (!b.classList.contains('appui')) return;
        b.classList.remove('appui');
        if (nom === 'rond') this.rondTactile = false;
        // Rond : appui court = annuler, appui maintenu = courir
        if (e.type === 'pointerup' && (nom !== 'rond' || performance.now() - t0 < 260)) this.surBouton(nom);
      };
      b.addEventListener('pointerup', fin);
      b.addEventListener('pointercancel', fin);
      b.addEventListener('pointerleave', fin);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      // accessibilité : activation au clavier ou par lecteur d'écran
      b.addEventListener('click', (e) => e.detail === 0 && this.surBouton(nom));
    });
  }
  private manette(dt: number): void {
    const g = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard') ?? null;
    if (!g) return;
    const z = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
    const [x, y, rx, ry] = [z(g.axes[0] ?? 0), z(g.axes[1] ?? 0), z(g.axes[2] ?? 0), z(g.axes[3] ?? 0)];
    if (x || y || rx || ry || g.buttons.some((b) => b.pressed)) this.passer('manette');
    if (this.mode !== 'manette') return;
    this.axe.x = x;
    this.axe.y = -y;
    this.dx += rx * dt * 2.7 * this.sensibilite;
    this.dy += ry * dt * 1.8 * this.sensibilite;
    g.buttons.forEach((b, i) => {
      if (i < 4) {
        const n = MANETTE[i];
        if (n === 'rond') {
          if (b.pressed) this.rond += dt;
          if (!b.pressed && this.avant[i] && this.rond < 0.26) this.surBouton(n);
          if (!b.pressed) this.rond = 0;
        } else if (b.pressed && !this.avant[i]) this.surBouton(n);
      }
      this.avant[i] = b.pressed;
    });
    this.course = this.rond > 0.2 || (g.buttons[7]?.pressed ?? false);
  }
  maj(dt: number): void {
    const t = this.touches;
    const bas = (...c: string[]) => (c.some((k) => t.has(k)) ? 1 : 0);
    if (this.stick.id >= 0) {
      const d = Math.hypot(this.stick.x, this.stick.y), k = d < 0.12 ? 0 : 1;
      this.axe.x = this.stick.x * k;
      this.axe.y = -this.stick.y * k;
    } else {
      // event.code : KeyW/KeyA = touches Z/Q d'un clavier AZERTY, donc ZQSD et WASD marchent ensemble
      this.axe.x = bas('KeyD', 'ArrowRight') - bas('KeyA', 'ArrowLeft');
      this.axe.y = bas('KeyW', 'ArrowUp') - bas('KeyS', 'ArrowDown');
    }
    this.course = bas('ShiftLeft', 'ShiftRight') === 1 || this.rondTactile;
    this.manette(dt);
    const l = Math.hypot(this.axe.x, this.axe.y);
    if (l > 1) {
      this.axe.x /= l;
      this.axe.y /= l;
    }
    if (this.bloque) this.axe.x = this.axe.y = 0;
  }
  lireRotation(): [number, number] {
    const r: [number, number] = this.bloque ? [0, 0] : [borner(this.dx, -1, 1), borner(this.dy, -1, 1)];
    this.dx = this.dy = 0;
    return r;
  }
}
