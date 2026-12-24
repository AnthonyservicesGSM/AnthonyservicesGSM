/** Bulle du chat : suit sa tête à l'écran. Deux champs séparés : son nom, et le message qu'on lui écrit. */
import { CAT_NAME_MAX, MESSAGE_MAX } from '../cat/memory.ts';
import { ICONS, KEYS } from './icons.ts';
import { el } from './ui.ts';

const icon = (html: string) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstElementChild!; };
export class Bubble {
  onSend: (text: string) => void = () => {};
  onName: (text: string) => void = () => {};
  onPet: () => void = () => {};
  /** le joueur ouvre ou referme le champ du nom */
  onRename: () => void = () => {};
  onClose: () => void = () => {};
  onFocus: () => void = () => {};
  private root = document.querySelector<HTMLElement>('#bubble')!;
  private title = el('h2', { id: 'bubble-title' });
  private pen = el('button', { type: 'button', class: 'pen', click: () => this.onRename() }, icon(ICONS.pen), 'Renommer');
  private text = el('p', { 'aria-live': 'polite' });
  private area = el('textarea', { rows: 1, maxlength: MESSAGE_MAX, enterkeyhint: 'send', autocomplete: 'off', placeholder: 'Lui écrire…', 'aria-label': 'Votre message au chat' });
  private nick = el('input', { type: 'text', maxlength: CAT_NAME_MAX, enterkeyhint: 'done', autocomplete: 'off', placeholder: 'Son nom', 'aria-label': 'Le nom du chat' });
  private nameForm = el('form', { class: 'nom', submit: (e) => { e.preventDefault(); this.sendName(); } }, this.nick, el('button', { type: 'submit', class: 'main' }, 'Valider'));
  private shown = '';
  private pet = el('button', { type: 'button', click: () => this.onPet() }, icon(KEYS.triangle), 'Caresser');
  private note = el('small', {});
  private size = { w: 0, h: 0 };

  constructor() {
    const send = el('button', { type: 'submit', class: 'main', 'aria-label': 'Envoyer' }); send.append(icon(ICONS.send));
    const form = el('form', { submit: (e) => { e.preventDefault(); this.send(); } }, this.area, send);
    this.area.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); this.send(); } });
    for (const f of [this.area, this.nick]) f.addEventListener('focus', () => this.onFocus());
    this.root.append(el('header', {}, this.title, this.pen, el('button', { type: 'button', class: 'x', 'aria-label': 'Fermer', click: () => this.onClose() }, icon(KEYS.cross))), this.text, this.nameForm, form, el('footer', {}, this.pet, this.note));
    // sans cela, toucher « Envoyer » referme le clavier et déplace le bouton sous le doigt
    this.root.addEventListener('mousedown', (e) => { if (this.typing && (e.target as HTMLElement).closest('form button')) e.preventDefault(); });
    new ResizeObserver(() => this.measure()).observe(this.root);
  }
  private measure() { this.size = { w: this.root.offsetWidth, h: this.root.offsetHeight }; }
  private send() {
    const t = this.area.value.trim();
    if (!t) { this.area.focus(); return; }
    this.area.value = '';
    this.onSend(t);
  }
  private sendName() {
    const t = this.nick.value.trim();
    if (!t) { this.nick.focus(); return; }
    this.onName(t);
  }
  get open() { return !this.root.hidden; }
  get typing() { const a = document.activeElement; return a === this.area || a === this.nick; }
  /** le champ du nom s'il est ouvert, sinon celui du message */
  focus() { this.blur(); (this.nameForm.hidden ? this.area : this.nick).focus({ preventScroll: true }); }
  blur() { this.area.blur(); this.nick.blur(); }
  /** propose un nom, que le joueur corrige ou valide */
  propose(name: string) { this.nick.value = name; }
  /** ce texte était un message : il passe dans le bon champ */
  toMessage(t: string) { this.nick.value = ''; this.area.value = t; this.nick.blur(); this.area.focus({ preventScroll: true }); }
  show(o: { name: string; naming: boolean; canPet: boolean; note?: string }) {
    // appelé à chaque image : la page n'est touchée que si quelque chose change
    const k = JSON.stringify(o);
    if (k !== this.shown) {
      this.shown = k;
      this.title.textContent = o.name || 'Un chat';
      this.pen.hidden = !o.name;
      this.pen.setAttribute('aria-expanded', String(o.naming));
      if (this.nameForm.hidden === o.naming) this.nick.value = '';
      this.nameForm.hidden = !o.naming;
      this.pet.hidden = !o.canPet;
      this.note.textContent = o.note ?? '';
    }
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
