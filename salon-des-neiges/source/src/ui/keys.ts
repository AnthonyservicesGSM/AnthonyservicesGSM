/** Clavier du piano à l'écran : deux octaves au doigt (une en portrait), touches d'ordinateur, octaves et pédale. */
import { FIRST, isBlack, LAST } from '../music/voice.ts';
import { NOTE_COLORS } from '../music/piano.ts';
import { ICONS } from './icons.ts';
import { el } from './ui.ts';

const CODES = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK', 'KeyO', 'KeyL', 'KeyP', 'Semicolon'];
export class PianoKeys {
  onDown: (n: number) => void = () => {}; onUp: (n: number) => void = () => {};
  onPedal: (on: boolean) => void = () => {}; onLeave: () => void = () => {}; onMusic: () => void = () => {}; onMove: (from: number, to: number) => void = () => {};
  open = false;
  /** première note affichée : toujours un do, sauf tout en bas */
  from = 48;
  private box = document.querySelector<HTMLElement>('#piano')!;
  private keys = el('div', { class: 'keys' });
  private pedalButton = el('button', { type: 'button', 'aria-pressed': 'false', click: () => this.pedal(!this.held) }, 'Pédale');
  private range = el('b', {});
  private held = false;
  private fingers = new Map<number, number>();
  private typed = new Map<string, number>();
  private count = 24;
  constructor() {
    const svg = (h: string) => { const t = document.createElement('template'); t.innerHTML = h; return t.content.firstElementChild!; };
    const b = (label: string, text: Node | string, run: () => void) => el('button', { type: 'button', 'aria-label': label, click: (e) => { (e.currentTarget as HTMLElement).blur(); run(); } }, text);
    this.box.replaceChildren(el('div', { class: 'bar2' }, b('Octave plus grave', '−', () => this.shift(-12)), this.range, b('Octave plus aiguë', '+', () => this.shift(12)), this.pedalButton, b('Mes musiques', svg(ICONS.note), () => this.onMusic()), b('Quitter le piano', svg(ICONS.x), () => this.onLeave())), this.keys);
    const k = this.keys, at = (e: PointerEvent) => Number((document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-n]') as HTMLElement | null)?.dataset.n ?? 0);
    const press = (e: PointerEvent) => { const n = at(e), was = this.fingers.get(e.pointerId); if (n === was) return; if (was) this.up(was); if (n) { this.fingers.set(e.pointerId, n); this.down(n); } else this.fingers.set(e.pointerId, 0); };
    k.addEventListener('pointerdown', (e) => { e.preventDefault(); k.setPointerCapture(e.pointerId); this.fingers.delete(e.pointerId); press(e); });
    k.addEventListener('pointermove', (e) => { if (this.fingers.has(e.pointerId)) press(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) k.addEventListener(t, (e) => { const n = this.fingers.get(e.pointerId); if (n) this.up(n); this.fingers.delete(e.pointerId); });
    k.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', (e) => {
      if (!this.open || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.panel:not([hidden])')) return;
      const i = CODES.indexOf(e.code);
      if (i >= 0) { e.preventDefault(); const n = this.from + i; if (!e.repeat && !this.typed.has(e.code) && n <= LAST) { this.typed.set(e.code, n); this.down(n); } }
      else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); if (!e.repeat) this.shift(e.code === 'ArrowLeft' ? -12 : 12); }
      else if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) this.pedal(true); }
      else if (e.code === 'Escape') { e.preventDefault(); this.onLeave(); }
    });
    addEventListener('keyup', (e) => { const n = this.typed.get(e.code); if (n) { this.typed.delete(e.code); this.up(n); } if (this.open && e.code === 'Space') this.pedal(false); });
    addEventListener('blur', () => this.release());
    addEventListener('resize', () => { if (this.open) this.draw(); });
  }
  private down(n: number) { this.mark(n, true); this.onDown(n); }
  private up(n: number) { this.mark(n, false); this.onUp(n); }
  private mark(n: number, on: boolean) { this.keys.querySelector(`[data-n="${n}"]`)?.classList.toggle('on', on); }
  private release() { for (const n of [...this.fingers.values(), ...this.typed.values()]) if (n) this.up(n); this.fingers.clear(); this.typed.clear(); }
  private pedal(on: boolean) { this.held = on; this.pedalButton.setAttribute('aria-pressed', String(on)); this.pedalButton.blur(); this.onPedal(on); }
  shift(d: number) { const f = Math.min(LAST - this.count, Math.max(12, this.from + d)); if (f === this.from) return; this.release(); this.from = f; this.draw(); }
  private draw() {
    this.count = innerWidth < 560 ? 12 : innerWidth < 1100 ? 24 : 36;
    this.from = Math.min(LAST - this.count, this.from);
    const a = this.from, b = Math.max(FIRST + 11, a + this.count - 1 + (a + this.count === LAST ? 1 : 0)), list = Array.from({ length: b - a + 1 }, (_, i) => a + i).filter((n) => n >= FIRST), w = list.filter((n) => !isBlack(n)).length;
    let i = 0;
    this.keys.replaceChildren(...list.map((n) => { const k = isBlack(n), x = k ? i - 0.31 : i++; return el('i', { class: k ? 'n' : 'b', 'data-n': n, style: `left:${(x / w) * 100}%;width:${((k ? 0.62 : 1) / w) * 100}%;--c:#${NOTE_COLORS[n % 12].toString(16).padStart(6, '0')}` }, n % 12 === 0 ? `Do${n / 12 - 2}` : ''); }));
    this.range.textContent = a < FIRST ? 'La' : `Do${a / 12 - 2}`;
    this.onMove(Math.max(FIRST, a), b);
  }
  show() { if (this.open) return; this.open = true; this.box.hidden = false; document.body.classList.add('piano'); this.draw(); }
  hide() { if (!this.open) return; this.release(); this.pedal(false); this.open = false; this.box.hidden = true; document.body.classList.remove('piano'); }
  get height() { return this.box.hidden ? 0 : innerHeight - this.box.getBoundingClientRect().top; }
}
