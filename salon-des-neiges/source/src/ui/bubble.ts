/** Bulle du chat : suit sa tête à l'écran, sans dépasser 30 % de sa hauteur. Deux champs séparés, un seul visible à la fois : son nom, ou le message. */
import { CAT_NAME_MAX, MESSAGE_MAX } from '../cat/memory.ts';
import { ICONS } from './icons.ts';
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
  private pen = el('button', { type: 'button', class: 'x', click: () => this.onRename() });
  private text = el('p', { 'aria-live': 'polite' });
  private area = el('textarea', { rows: 1, maxlength: MESSAGE_MAX, enterkeyhint: 'send', autocomplete: 'off', 'aria-label': 'Votre message au chat' });
  private nick = el('input', { type: 'text', maxlength: CAT_NAME_MAX, enterkeyhint: 'done', autocomplete: 'off', placeholder: 'Son nom', 'aria-label': 'Le nom du chat' });
  private nameForm = el('form', { class: 'nom', submit: (e) => { e.preventDefault(); this.sendName(); } }, this.nick, el('button', { type: 'submit', class: 'main' }, 'Valider'));
  private shown = '';
  private pet = el('button', { type: 'button', class: 'x', 'aria-label': 'Caresser', title: 'Caresser', click: () => this.onPet() }, icon(ICONS.heart));
  private form: HTMLElement;
  /** bas de la zone libre : au-dessus du joystick et des boutons */
  private floor = Infinity;
  private size = { w: 0, h: 0 };

  constructor() {
    const send = el('button', { type: 'submit', class: 'main', 'aria-label': 'Envoyer' }); send.append(icon(ICONS.send));
    const form = this.form = el('form', { submit: (e) => { e.preventDefault(); this.send(); } }, this.area, send);
    this.area.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); this.send(); } });
    for (const f of [this.area, this.nick]) f.addEventListener('focus', () => this.onFocus());
    this.root.append(this.title, el('div', { class: 'acts-chat' }, this.pen, this.pet, el('button', { type: 'button', class: 'x', 'aria-label': 'Fermer', click: () => this.onClose() }, icon(ICONS.x))), this.text, this.nameForm, form);
    // sans cela, toucher « Envoyer » referme le clavier et déplace le bouton sous le doigt
    this.root.addEventListener('mousedown', (e) => { if (this.typing && (e.target as HTMLElement).closest('form button')) e.preventDefault(); });
    new ResizeObserver(() => this.measure()).observe(this.root);
  }
  private measure() {
    this.size = { w: this.root.offsetWidth, h: this.root.offsetHeight };
    const tops = [...document.querySelectorAll('#stick, #pads')].map((e) => e.getBoundingClientRect()).filter((b) => b.height).map((b) => b.top);
    this.floor = tops.length ? Math.min(...tops) - 8 : Infinity;
  }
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
  show(o: { name: string; naming: boolean; canPet: boolean; note: string }) {
    // appelé à chaque image : la page n'est touchée que si quelque chose change
    const k = JSON.stringify(o);
    if (k !== this.shown) {
      this.shown = k;
      this.title.textContent = o.name || 'Un chat';
      const word = !o.naming ? (o.name ? 'Changer son nom' : 'Lui donner un nom') : o.name ? 'Garder ce nom' : 'Lui écrire sans le nommer';
      this.pen.replaceChildren(icon(o.naming ? ICONS.talk : ICONS.pen)); this.pen.setAttribute('aria-label', word); this.pen.title = word;
      if (this.nameForm.hidden === o.naming) this.nick.value = '';
      this.nameForm.hidden = !o.naming; this.form.hidden = o.naming;
      this.pet.hidden = !o.canPet;
      this.area.placeholder = o.note;
    }
    if (this.root.hidden) { this.root.hidden = false; this.measure(); }
  }
  say(t: string) { this.root.classList.remove('thinking'); if (this.text.textContent !== t) this.text.textContent = t; }
  think() { this.root.classList.add('thinking'); this.text.textContent = 'Mrrr…'; }
  hide() { if (this.root.hidden) return; this.blur(); this.root.hidden = true; this.root.classList.remove('thinking'); }
  /** place affichée : elle glisse vers la meilleure place au lieu de sauter */
  private at: { x: number; y: number } | null = null;
  /** pose la pointe de la bulle en (x, y), sans sortir de l'écran visible ni cacher le visage du personnage */
  place(x: number, y: number, face: Box | null) {
    if (this.root.hidden) { this.at = null; return; }
    const v = window.visualViewport, top = (v?.offsetTop ?? 0) + (this.typing ? 8 : 64), bottom = (v?.offsetTop ?? 0) + (v?.height ?? innerHeight) - 8, { w, h } = this.size;
    const floor = Math.max(top, (this.typing ? bottom : Math.min(bottom, this.floor)) - h), side = innerWidth - w - 10;
    const X = (n: number) => Math.round(Math.max(10, Math.min(side, n))), Y = (n: number) => Math.round(Math.max(top, Math.min(floor, n)));
    // au-dessus du chat d'abord ; sinon à côté de sa tête, sous le visage du personnage, au-dessus, ou en dessous du chat
    const ups = [Y(y - h - 14), Y(y - h / 2), ...(face ? [Y(face.y1 + 6), Y(face.y0 - h - 6)] : []), Y(y + 90), top, floor], sides = [X(x - w / 2), X(x + 58), X(x - w - 58), 10, X(side)];
    const cut = (l: number, u: number, b: Box) => Math.max(0, Math.min(l + w, b.x1) - Math.max(l, b.x0)) * Math.max(0, Math.min(u + h, b.y1) - Math.max(u, b.y0));
    const cat = { x0: x - 34, x1: x + 34, y0: y - 4, y1: y + 62 };
    let left = sides[0], up = ups[0], best = Infinity;
    for (const u of ups) for (const l of sides) {
      const cost = (face ? cut(l, u, face) * 6 : 0) + cut(l, u, cat) * 5 + (Math.abs(l + w / 2 - x) + Math.abs(u + h + 14 - y)) * 2;
      if (cost < best) { best = cost; left = l; up = u; }
    }
    const p = this.at ??= { x: left, y: up };
    if (this.typing) { p.x = left; p.y = up; } else { p.x += (left - p.x) * 0.2; p.y += (up - p.y) * 0.2; }
    p.y = Math.min(p.y, floor); p.x = Math.min(p.x, Math.max(10, side));
    this.root.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
    this.root.style.setProperty('--ax', `${Math.round(Math.min(w - 28, Math.max(28, x - p.x)))}px`);
    this.root.classList.toggle('far', Math.abs(p.y + h + 14 - y) > 60 || x < p.x || x > p.x + w);
  }
}
export interface Box { x0: number; x1: number; y0: number; y1: number }
