/** Bulle du chat : suit sa tête à l'écran, avec un champ pour lui écrire. */
import { MESSAGE_MAX } from '../cat/memory.ts';
import { ICONS, KEYS } from './icons.ts';
import { el } from './ui.ts';

const icon = (html: string) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstElementChild!; };
export class Bubble {
  onSend: (text: string) => void = () => {};
  onPet: () => void = () => {};
  onRename: () => void = () => {};
  onClose: () => void = () => {};
  onFocus: () => void = () => {};
  private root = document.querySelector<HTMLElement>('#bubble')!;
  private title = el('h2', { id: 'bubble-title' });
  private pen = el('button', { type: 'button', class: 'x', 'aria-label': 'Changer son nom', click: () => this.onRename() });
  private text = el('p', { 'aria-live': 'polite' });
  private area = el('textarea', { rows: 1, maxlength: MESSAGE_MAX, enterkeyhint: 'send', autocomplete: 'off' });
  private pet = el('button', { type: 'button', click: () => this.onPet() }, icon(KEYS.triangle), 'Caresser');
  private note = el('small', {});
  private size = { w: 0, h: 0 };

  constructor() {
    this.pen.append(icon(ICONS.pen));
    const send = el('button', { type: 'submit', class: 'main', 'aria-label': 'Envoyer' }); send.append(icon(ICONS.send));
    const form = el('form', { submit: (e) => { e.preventDefault(); this.send(); } }, this.area, send);
    this.area.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); this.send(); } });
    this.area.addEventListener('focus', () => this.onFocus());
    this.root.append(el('header', {}, this.title, this.pen, el('button', { type: 'button', class: 'x', 'aria-label': 'Fermer', click: () => this.onClose() }, icon(KEYS.cross))), this.text, form, el('footer', {}, this.pet, this.note));
    new ResizeObserver(() => this.measure()).observe(this.root);
  }
  private measure() { this.size = { w: this.root.offsetWidth, h: this.root.offsetHeight }; }
  private send() {
    const t = this.area.value.trim();
    if (!t) { this.area.focus(); return; }
    this.area.value = '';
    this.onSend(t);
  }
  get open() { return !this.root.hidden; }
  get typing() { return document.activeElement === this.area; }
  focus() { this.area.focus({ preventScroll: true }); }
  blur() { this.area.blur(); }
  show(o: { name: string; naming: boolean; canPet: boolean; note?: string }) {
    this.title.textContent = o.name || 'Un chat';
    this.pen.hidden = !o.name || o.naming;
    this.pet.hidden = !o.canPet;
    this.note.textContent = o.note ?? '';
    const hint = o.naming ? 'Son nom' : 'Lui écrire…';
    this.area.placeholder = hint; this.area.setAttribute('aria-label', o.naming ? 'Le nom du chat' : 'Votre message au chat'); this.area.maxLength = o.naming ? 20 : MESSAGE_MAX;
    if (this.root.hidden) { this.root.hidden = false; this.measure(); }
  }
  say(t: string) { this.root.classList.remove('thinking'); if (this.text.textContent !== t) this.text.textContent = t; }
  think() { this.root.classList.add('thinking'); this.text.textContent = 'Mrrr…'; }
  hide() { if (this.root.hidden) return; this.blur(); this.root.hidden = true; this.root.classList.remove('thinking'); }
  /** pose la pointe de la bulle en (x, y), sans jamais sortir de l'écran visible */
  place(x: number, y: number) {
    if (this.root.hidden) return;
    const v = window.visualViewport, top = (v?.offsetTop ?? 0) + (this.typing ? 8 : 64), bottom = (v?.offsetTop ?? 0) + (v?.height ?? innerHeight) - 8, { w, h } = this.size;
    // écran trop bas pour se poser au-dessus : la bulle passe à côté de la tête
    const beside = y - h - 14 < top - 24 && innerWidth > w * 2 + 120, right = x + 58 + w < innerWidth - 10;
    const left = beside ? (right ? x + 58 : Math.max(10, x - w - 58)) : Math.min(innerWidth - w - 10, Math.max(10, x - w / 2)), up = Math.max(top, Math.min(bottom - h, beside ? top : y - h - 14));
    this.root.style.transform = `translate(${Math.round(left)}px, ${Math.round(up)}px)`;
    this.root.style.setProperty('--ax', `${Math.round(Math.min(w - 28, Math.max(28, x - left)))}px`);
    this.root.classList.toggle('far', beside || Math.abs(up + h + 14 - y) > 60);
  }
}
