/** Interface : écran d'accueil, panneau unique, petit compte à rebours, messages. */
import type { Action, Key, PanelView } from '../core/proximity.ts';
import { NAME_MAX, cleanName, type Quality, type Settings } from '../core/store.ts';
import { CARD_COLORS, WISH_MAX, cleanText, type Wish } from '../core/wishes.ts';
import type { Split } from '../core/clock.ts';
import { ICONS, KEYS } from './icons.ts';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
type Attrs = Record<string, string | number | boolean | ((e: Event) => void)>;
/** Crée un élément ; les textes passent toujours par des nœuds texte. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === 'function') e.addEventListener(k, v);
    else if (k === 'style') e.style.cssText = String(v);
    else if (typeof v === 'boolean') e.toggleAttribute(k, v);
    else e.setAttribute(k, String(v));
  }
  e.append(...kids);
  return e;
}
const icon = (html: string) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstElementChild!; };
const COLOR_NAMES = ['Crème', 'Grenat', 'Vert sapin', 'Or', 'Bleu nuit'];

export type MenuActions = {
  settings: () => Settings;
  change: (p: Partial<Settings>) => void;
  exportData: () => void;
  importData: (f: File) => Promise<void>;
  clearAll: () => Promise<void>;
  level: () => string;
  persistent: () => boolean;
};
export class UI {
  readonly pads = {} as Record<Key, HTMLElement>;
  readonly stick = $('#stick');
  readonly knob = $('#knob');
  onClose: () => void = () => {};
  private panel = $('#panel');
  private key = '';
  private actions: Action[] = [];
  private cancel: (() => void) | null = null;
  private toastTimer = 0;
  private miniText = '';

  constructor() {
    for (const b of document.querySelectorAll<HTMLElement>('#pads button')) { const k = b.dataset.key as Key; b.append(icon(KEYS[k])); this.pads[k] = b; }
    $('#btn-settings').append(icon(ICONS.gear));
    $('#btn-insta').append(icon(ICONS.insta));
    const vv = window.visualViewport;
    const fit = () => {
      const kb = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
      document.documentElement.style.setProperty('--kb', `${kb}px`);
      this.fit();
    };
    vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit);
    window.addEventListener('resize', fit);
    document.addEventListener('focusin', (e) => document.body.classList.toggle('typing', this.touch && (e.target as HTMLElement).tagName === 'TEXTAREA'));
    document.addEventListener('focusout', () => document.body.classList.remove('typing'));
  }
  private touch = false;
  setTouch(t: boolean) { this.touch = t; document.body.classList.toggle('touch', t); $('#touch').hidden = !t; $('#keys').hidden = t; this.fit(); }
  hideHelp() { $('#keys').classList.add('gone'); }

  /* ------------------------------------------------------------ accueil */
  entry(name: string, enter: (name: string) => void) {
    const input = $<HTMLInputElement>('#name');
    input.value = name; input.maxLength = NAME_MAX;
    input.addEventListener('input', () => input.setCustomValidity(cleanName(input.value) ? '' : 'Écrivez votre prénom (1 à 16 caractères).'));
    $('#entry-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const n = cleanName(input.value);
      if (!n) { input.setCustomValidity('Écrivez votre prénom (1 à 16 caractères).'); input.reportValidity(); return; }
      input.blur();
      $('#entry-form').hidden = true;
      $('#loading').hidden = false;
      enter(n);
    });
  }
  progress(p: number, text = 'Chargement du salon') {
    const v = Math.round(p * 100);
    $('.bar i').style.transform = `scaleX(${p})`;
    $('.bar').setAttribute('aria-valuenow', String(v));
    $('#loading-text').textContent = v >= 100 ? 'On allume le feu…' : `${text}, ${v} %`;
  }
  fail(message: string) {
    $('#entry-form').hidden = true; $('#loading').hidden = true;
    const f = $('#failure');
    f.hidden = false; f.querySelector('p')!.textContent = message;
    f.querySelector('button')!.addEventListener('click', () => location.reload());
    $('#entry').classList.remove('leaving'); $('#entry').hidden = false;
  }
  open() {
    $('#hud').hidden = false;
    $('#entry').classList.add('leaving');
    setTimeout(() => { $('#entry').hidden = true; }, 1200);
  }

  /* ------------------------------------------------------------ panneau */
  get shown() { return this.key; }
  /** le visiteur écrit ou règle quelque chose : ne pas remplacer le panneau */
  get busy() { return this.key.startsWith('!'); }
  private render(key: string, title: string, body: (Node | string)[], actions: Action[], cancel: (() => void) | null) {
    this.key = key; this.actions = actions; this.cancel = cancel;
    this.panel.replaceChildren(
      el('header', {}, el('h2', { id: 'panel-title' }, title), el('button', { type: 'button', class: 'x', 'aria-label': 'Fermer', click: () => this.dismiss() }, icon(KEYS.cross))),
      el('div', { class: 'body' }, ...body),
    );
    if (actions.length) this.panel.append(el('div', { class: 'acts' }, ...actions.map((a, i) => el('button', { type: 'button', class: i === 0 ? 'main' : '', click: () => a.run() }, icon(KEYS[a.key]), a.label))));
    if (this.panel.hidden) this.panel.hidden = false;
    this.lights();
    this.fit();
  }
  private lights() { for (const k of Object.keys(this.pads) as Key[]) this.pads[k].classList.toggle('live', this.actions.some((a) => a.key === k)); }
  /** Jamais plus de 35 % de l'écran. */
  private fit() {
    if (this.panel.hidden) return;
    const w = this.panel.offsetWidth || 340;
    this.panel.style.setProperty('--panel-h', `${Math.floor(Math.min((0.345 * innerWidth * innerHeight) / w, innerHeight - 24))}px`);
  }
  /** Panneau automatique d'un objet. */
  show(v: PanelView) {
    if (v.key === this.key) return;
    const body: Node[] = [];
    if (v.quote) body.push(el('blockquote', { style: `--c:${v.quote.color}` }, v.quote.text));
    if (v.text) body.push(el('p', { class: 'muted' }, v.text));
    this.render(v.key, v.title, body, v.actions, null);
  }
  hide() { if (this.panel.hidden) return; this.panel.hidden = true; this.key = ''; this.actions = []; this.cancel = null; this.lights(); }
  /** Croix du panneau, ou Rond. */
  dismiss() { const c = this.cancel; this.hide(); if (c) c(); else this.onClose(); }
  /** Une touche de manette, clavier ou écran ; vrai si le panneau l'a prise. */
  press(k: Key): boolean {
    if (this.panel.hidden) return false;
    const f = document.activeElement as HTMLElement | null;
    if (k === 'cross' && this.nav && f && this.panel.contains(f)) { this.nav = false; f.click(); return true; }
    const a = this.actions.find((x) => x.key === k);
    if (a) { a.run(); return true; }
    if (k === 'cross' || k === 'circle') { this.dismiss(); return true; }
    return false;
  }
  private nav = false;
  navigate(d: number) {
    if (this.panel.hidden) return;
    const list = [...this.panel.querySelectorAll<HTMLElement>('button, input, textarea')].filter((e) => e.offsetParent);
    const i = list.indexOf(document.activeElement as HTMLElement);
    list[(i + d + list.length) % list.length]?.focus();
    this.nav = true;
  }

  /** Écrire ou modifier un vœu. */
  editor(w: Wish | null, done: (text: string, color: number) => void, cancel: () => void) {
    let color = w?.color ?? 0;
    const count = el('span', { class: 'count' });
    const area = el('textarea', { maxlength: WISH_MAX, 'aria-label': 'Votre vœu', placeholder: 'Je souhaite…', input: () => refresh() });
    const refresh = () => { count.textContent = `${[...area.value].length}/${WISH_MAX}`; };
    area.value = w?.text ?? '';
    refresh();
    const ok = () => {
      if (!cleanText(area.value)) { area.focus(); this.toast('Écrivez d’abord votre vœu.'); return; }
      area.blur(); this.hide(); done(area.value, color);
    };
    const colors = el('fieldset', { class: 'swatches', 'aria-label': 'Couleur de la carte' }, ...CARD_COLORS.map((c, i) => el('label', { title: COLOR_NAMES[i] },
      el('input', { type: 'radio', name: 'card', 'aria-label': COLOR_NAMES[i], checked: i === color, change: () => { color = i; } }), el('i', { style: `--c:${c}` }))));
    this.render('!editor', w ? 'Modifier le vœu' : 'Écrire un vœu', [area, el('div', { class: 'under' }, colors, count)], [
      { key: 'cross', label: w ? 'Enregistrer' : 'Prendre la carte', run: ok },
      { key: 'circle', label: 'Annuler', run: () => { this.hide(); cancel(); } },
    ], cancel);
    if (!this.touch) area.focus();
  }
  confirm(title: string, text: string, yes: string, run: () => void) {
    this.render('!confirm', title, [el('p', { class: 'muted' }, text)], [{ key: 'square', label: yes, run: () => { this.hide(); run(); } }, { key: 'circle', label: 'Annuler', run: () => this.dismiss() }], () => this.onClose());
  }
  inventory(name: string, carried: Wish | null, hung: Wish[]) {
    const body: Node[] = [];
    if (carried) body.push(el('p', { class: 'muted' }, 'Dans vos mains, à accrocher au sapin :'), el('blockquote', { style: `--c:${CARD_COLORS[carried.color]}` }, carried.text));
    else body.push(el('p', { class: 'muted' }, 'Vos mains sont vides. Les cartes vous attendent sur la table basse.'));
    if (hung.length) body.push(el('ul', { class: 'list' }, ...[...hung].sort((a, b) => b.at - a.at).map((w) => el('li', {}, el('i', { style: `--c:${CARD_COLORS[w.color]}` }), w.text))));
    this.render('!inventory', hung.length ? `Vœux de ${name} (${hung.length})` : `Vœux de ${name}`, body, [], () => this.onClose());
  }

  /* ----------------------------------------------------------- réglages */
  settings(m: MenuActions, tab: 'image' | 'son' | 'date' | 'memoire' = 'image') {
    const s = m.settings();
    const tabs = el('div', { class: 'tabs', role: 'tablist' }, ...([['image', 'Image'], ['son', 'Son'], ['date', 'Date'], ['memoire', 'Mémoire']] as const).map(([id, t]) =>
      el('button', { type: 'button', role: 'tab', 'aria-selected': String(id === tab), click: () => this.settings(m, id) }, t)));
    const range = (label: string, value: number, min: number, max: number, set: (v: number) => void) => el('label', { class: 'field' }, el('span', {}, label), el('input', { type: 'range', min, max, step: 0.05, value, input: (e) => set(Number((e.target as HTMLInputElement).value)) }));
    const check = (label: string, on: boolean, set: (v: boolean) => void) => el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: on, change: (e) => set((e.target as HTMLInputElement).checked) }), label);
    const body: Node[] = [tabs];
    if (tab === 'image') {
      const seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'Qualité' }, ...([['auto', 'Auto'], ['leger', 'Léger'], ['moyen', 'Moyen'], ['ultra', 'Ultra']] as [Quality, string][]).map(([q, t]) =>
        el('button', { type: 'button', 'aria-pressed': String(s.quality === q), click: () => { m.change({ quality: q }); this.settings(m, 'image'); } }, t)));
      body.push(el('div', { class: 'field' }, el('span', {}, 'Qualité'), seg), el('p', { class: 'muted' }, `Niveau actuel : ${m.level()}. Le nombre d’aiguilles et de flocons change à la prochaine visite.`), range('Sensibilité du regard', s.sensitivity, 0.4, 2, (v) => m.change({ sensitivity: v })));
    } else if (tab === 'son') {
      body.push(range('Volume', s.volume, 0, 1, (v) => m.change({ volume: v, muted: false })), check('Couper le son', s.muted, (v) => m.change({ muted: v })));
    } else if (tab === 'date') {
      const input = el('input', { type: 'datetime-local', value: s.target.slice(0, 16), 'aria-label': 'Date et heure cible' });
      input.addEventListener('change', () => { if (input.value) { m.change({ target: `${input.value.slice(0, 16)}:00` }); this.toast('Compte à rebours mis à jour.'); } });
      body.push(el('div', { class: 'field' }, el('span', {}, 'Le compte à rebours vise'), input), el('p', { class: 'muted' }, 'Heure de cet appareil.'),
        el('div', { class: 'row' }, el('button', { type: 'button', click: () => { m.change({ target: '2027-01-01T00:00:00' }); this.settings(m, 'date'); } }, 'Revenir au 1er janvier 2027')),
        check('Afficher aussi le temps en haut de l’écran', s.mini, (v) => m.change({ mini: v })));
    } else {
      const file = el('input', { type: 'file', accept: 'application/json,.json', hidden: true });
      file.addEventListener('change', () => { const f = file.files?.[0]; if (f) m.importData(f).then(() => this.toast('Sauvegarde importée.'), (e: Error) => this.toast(e.message)); });
      body.push(el('p', { class: 'muted' }, m.persistent() ? 'Vos vœux et réglages restent sur cet appareil. Exportez-les pour les garder ailleurs.' : 'Ce navigateur refuse d’enregistrer (navigation privée ?). Exportez vos vœux avant de partir.'),
        el('div', { class: 'row' }, el('button', { type: 'button', click: m.exportData }, 'Exporter'), el('button', { type: 'button', click: () => file.click() }, 'Importer'),
          el('button', { type: 'button', click: () => this.confirm('Tout effacer ?', 'Votre prénom, vos réglages et tous vos vœux seront supprimés de cet appareil.', 'Tout effacer', () => void m.clearAll()) }, 'Tout effacer')), file);
    }
    this.render('!settings', 'Réglages', body, [], () => this.onClose());
  }

  /* --------------------------------------------------- petits éléments */
  mini(s: Split, over: boolean, visible: boolean) {
    const p = (n: number) => String(n).padStart(2, '0');
    const t = !visible ? '-' : over ? 'Bonne année' : `${s.days} j|${p(s.hours)}:${p(s.minutes)}:${p(s.seconds)}`;
    if (t === this.miniText) return;
    this.miniText = t;
    const b = $('#mini'), box = $('#mini-text');
    b.classList.toggle('folded', !visible);
    b.setAttribute('aria-label', visible ? 'Masquer le compte à rebours' : 'Afficher le compte à rebours');
    if (!visible) { box.replaceChildren(icon(ICONS.clock)); return; }
    const [d, h] = t.split('|');
    box.replaceChildren(...(h ? [el('b', {}, d), h] : [t]));
  }
  sound(on: boolean) { const b = $('#btn-sound'); b.replaceChildren(icon(on ? ICONS.sound : ICONS.mute)); b.setAttribute('aria-label', on ? 'Couper le son' : 'Remettre le son'); }
  toast(t: string) {
    const e = $('#toast');
    e.textContent = t; e.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => e.classList.remove('on'), 3600);
  }
  title(main: string | null, sub = '') {
    const e = $('#title');
    if (!main) { e.hidden = true; return; }
    if (!e.hidden) return;
    e.replaceChildren(el('div', {}, el('b', {}, main)), el('span', {}, sub));
    e.hidden = false;
  }
}
