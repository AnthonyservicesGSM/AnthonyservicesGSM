/** Interface : écran d'accueil, panneau unique, petit compte à rebours, messages. */
import { canInstall, install, installed, isApple } from '../core/install.ts';
import type { Action, Key, PanelView, TipIcon } from '../core/proximity.ts';
import { NAME_MAX, cleanName, type Quality, type Settings } from '../core/store.ts';
import { CARD_COLORS, WISH_MAX, cleanText, type Wish } from '../core/wishes.ts';
import type { Split } from '../core/clock.ts';
import type { Bus } from '../core/audio.ts';
import { KINDS, WEATHER_NAMES } from '../core/weather.ts';
import { DEFAULT_LOOK, GENDERS, SKINS, SLOTS_OF, SLOT_KEYS, SLOT_NAMES, type Look } from '../player/wardrobe.ts';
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
const COLOR_NAMES = ['Crème', 'Rouge', 'Vert', 'Or', 'Bleu', 'Rose'];

export type MenuActions = {
  settings: () => Settings;
  change: (p: Partial<Settings>) => void;
  exportData: () => void;
  importData: (f: File) => Promise<void>;
  clearAll: () => Promise<void>;
  level: () => string;
  persistent: () => boolean;
  /** efface ce que le chat a retenu */
  forget: () => void;
  /** la caméra passe devant l'avatar pendant l'essayage */
  fitting: (on: boolean) => void;
};
type Tab = 'image' | 'tenue' | 'son' | 'meteo' | 'date' | 'memoire';
const MIX_NAMES: [Bus, string][] = [['music', 'Musique'], ['steps', 'Pas'], ['fire', 'Feu'], ['weather', 'Météo'], ['cat', 'Chat'], ['kitchen', 'Cuisine']];
/** La cabine d'essayage de l'accueil. */
export type Fitting = { start: () => void; stop: () => void; show: (l: Look) => Promise<void> };

/** Tous les choix de l'avatar ; chaque appui est appliqué aussitôt. */
function wardrobe(look: Look, change: (l: Look) => void) {
  const box = el('div', { class: 'wardrobe' });
  const put = (l: Look) => { look = l; draw(); change(l); };
  const seg = (id: string, label: string, list: readonly { id: string; label: string }[], value: string, set: (id: string) => void) => el('div', { class: 'field' }, el('span', { id: `w-${id}` }, label),
    el('div', { class: 'seg', role: 'group', 'aria-labelledby': `w-${id}` }, ...list.map((o) => el('button', { type: 'button', 'data-k': `${id}-${o.id}`, 'aria-pressed': String(o.id === value), click: () => { if (o.id !== value) set(o.id); } }, o.label))));
  const draw = () => {
    const kept = box.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : undefined, g = look.gender, o = look[g];
    const skins = el('fieldset', { class: 'swatches', 'aria-label': 'Teint' }, ...SKINS.map((s) => el('label', { title: s.label },
      el('input', { type: 'radio', name: 'skin', 'data-k': `skin-${s.id}`, 'aria-label': s.label, checked: s.id === look.skin, change: () => put({ ...look, skin: s.id }) }), el('i', { style: `--c:${s.swatch}` }))));
    const slots = SLOT_KEYS.filter((s) => !look.suit || s === 'hair').map((s) => seg(s, SLOT_NAMES[s], SLOTS_OF[s][g], o[s], (id) => put({ ...look, [g]: { ...o, [s]: id } })));
    slots.splice(1, 0, seg('suit', 'Tenue', [{ id: 'non', label: 'Salon' }, { id: 'oui', label: 'Grand froid' }], look.suit ? 'oui' : 'non', (id) => put({ ...look, suit: id === 'oui' })));
    box.replaceChildren(el('div', { class: 'who' }, seg('gender', 'Avatar', GENDERS.map((id) => ({ id, label: id === 'femme' ? 'Femme' : 'Homme' })), g, (id) => put({ ...look, gender: id as Look['gender'] })), el('div', { class: 'field' }, el('span', {}, 'Teint'), skins)), ...slots);
    if (kept) box.querySelector<HTMLElement>(`[data-k="${kept}"]`)?.focus();
  };
  draw();
  return box;
}
/** durée d'un message, et délai avant de le revoir (ms) */
const TIP_TIME = 3000, REPEAT = 60_000;
const NAMES: Record<Key, string> = { square: 'E', cross: 'Espace', triangle: 'I', circle: 'Échap' };
export class UI {
  readonly pads = {} as Record<Key, HTMLElement>;
  readonly stick = $('#stick');
  readonly knob = $('#knob');
  onClose: () => void = () => {};
  private panel = $('#panel');
  private key = '';
  private actions: Action[] = [];
  private cancel: (() => void) | null = null;
  private tipTimer = 0;
  private miniText = '';

  constructor() {
    for (const b of document.querySelectorAll<HTMLElement>('#pads button')) { const k = b.dataset.key as Key; b.append(icon(KEYS[k]), el('small', {})); this.pads[k] = b; }
    $('#tip').append(this.tipIcon, this.tipText, el('button', { type: 'button', class: 'x', 'aria-label': 'Fermer le message', click: () => this.closeTip() }, icon(ICONS.x)));
    $('#btn-settings').append(icon(ICONS.gear));
    $('#btn-music').append(icon(ICONS.note));
    $('#btn-photo').append(icon(ICONS.camera));
    $('#btn-insta').append(icon(ICONS.insta));
    const vv = window.visualViewport;
    const fit = () => {
      const kb = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
      document.documentElement.style.setProperty('--kb', `${kb}px`);
      this.fit();
    };
    vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit);
    window.addEventListener('resize', fit);
    document.addEventListener('focusin', (e) => document.body.classList.toggle('typing', this.touch && (e.target as HTMLElement).matches('textarea, #bubble input')));
    document.addEventListener('focusout', () => document.body.classList.remove('typing'));
  }
  private touch = false;
  setTouch(t: boolean) { this.touch = t; document.body.classList.toggle('touch', t); $('#touch').hidden = !t; $('#keys').hidden = t; this.lights(); this.fit(); }
  hideHelp() { $('#keys').classList.add('gone'); }

  /* ------------------------------------------------------------ accueil */
  /**
   * Première visite : prénom, puis avatar. Au retour : « Continuer », avec
   * l'avatar enregistré, ou une nouvelle tenue.
   */
  entry(saved: { name: string; look: Look | null }, cabin: Fitting, enter: (name: string, look: Look) => void) {
    const input = $<HTMLInputElement>('#name'), root = $('#entry'), form = $('#entry-form'), sheet = $('#fitting-sheet'), note = $('#fitting-note');
    let name = saved.name, look = saved.look ?? DEFAULT_LOOK, wait = 0;
    const show = () => {
      clearTimeout(wait);
      wait = window.setTimeout(() => { note.textContent = 'La tenue arrive…'; }, 350);
      const mine = look;
      cabin.show(mine).then(() => { if (mine === look) { clearTimeout(wait); note.textContent = ''; } }, () => { if (mine === look) { clearTimeout(wait); note.textContent = 'La tenue n’a pas pu se charger. Vérifiez votre connexion, puis choisissez-la à nouveau.'; } });
    };
    const go = () => {
      clearTimeout(wait); cabin.stop();
      root.classList.remove('fitting'); $('#fitting').hidden = true; $('.entry-in').hidden = false;
      form.hidden = true; $('#loading').hidden = false;
      enter(name, look);
    };
    const step = (title: string, body: Node[], actions: Node[]) => {
      root.classList.add('fitting'); $('.entry-in').hidden = true; $('#fitting').hidden = false;
      sheet.replaceChildren(el('h2', { tabindex: -1 }, title), el('div', { class: 'body' }, ...body), el('div', { class: 'acts' }, ...actions));
      cabin.start(); show();
      sheet.querySelector('h2')!.focus({ preventScroll: true });
    };
    const button = (label: string, run: () => void, main = false) => el('button', { type: 'button', class: main ? 'main' : '', click: run }, label);
    const choose = () => step('Votre avatar', [wardrobe(look, (l) => { look = l; show(); })], [button('Entrer dans le salon', go, true)]);
    const ask = () => { cabin.stop(); root.classList.remove('fitting'); $('#fitting').hidden = true; $('.entry-in').hidden = false; form.hidden = false; input.focus(); };
    input.value = name; input.maxLength = NAME_MAX;
    input.addEventListener('input', () => input.setCustomValidity(cleanName(input.value) ? '' : 'Écrivez votre prénom (1 à 16 caractères).'));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const n = cleanName(input.value);
      if (!n) { input.setCustomValidity('Écrivez votre prénom (1 à 16 caractères).'); input.reportValidity(); return; }
      input.blur();
      name = n;
      choose();
    });
    if (name && saved.look) step(`Bon retour, ${name}`, [el('p', { class: 'muted' }, 'Le feu brûle encore.')], [button('Continuer', go, true), button('Changer de tenue', choose), button('Changer de prénom', ask)]);
  }
  progress(p: number, text = 'Chargement du salon') {
    const v = Math.round(p * 100);
    $('.bar i').style.transform = `scaleX(${p})`;
    $('.bar').setAttribute('aria-valuenow', String(v));
    $('#loading-text').textContent = v >= 100 ? 'On allume le feu…' : `${text}, ${v} %`;
  }
  fail(message: string) {
    $('#entry').classList.remove('fitting'); $('#fitting').hidden = true; $('.entry-in').hidden = false;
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
  /** une fenêtre dont le contenu vit ailleurs */
  sheet(key: `!${string}`, title: string, body: Node[], cancel: () => void) { this.render(key, title, body, [], cancel); }
  /** touches utiles sans panneau : la bulle du chat */
  private extra: Partial<Record<Key, string>> = {};
  hint(o: Partial<Record<Key, string>>) { if (JSON.stringify(o) !== JSON.stringify(this.extra)) { this.extra = o; this.lights(); } }
  /** boutons ronds allumés, avec le mot de l'action dedans ; à la souris, une ligne en bas de l'écran */
  private lights() {
    for (const k of Object.keys(this.pads) as Key[]) {
      const word = this.actions.find((a) => a.key === k)?.short ?? (this.panel.hidden ? this.extra[k] : undefined), b = this.pads[k];
      b.classList.toggle('live', word !== undefined);
      b.querySelector('small')!.textContent = this.panel.hidden ? word ?? '' : '';
    }
    const list = this.touch || !this.panel.hidden ? [] : this.actions, todo = $('#todo');
    todo.hidden = !list.length;
    todo.replaceChildren(...list.map((a) => el('button', { type: 'button', click: () => { (document.activeElement as HTMLElement | null)?.blur(); this.press(a.key); } }, el('kbd', {}, NAMES[a.key]), a.label)));
  }
  /** Jamais plus de 35 % de l'écran. */
  private fit() {
    if (this.panel.hidden) return;
    const w = this.panel.offsetWidth || 340;
    this.panel.style.setProperty('--panel-h', `${Math.floor(Math.min((0.345 * innerWidth * innerHeight) / w, innerHeight - 24))}px`);
  }
  /** L'objet dont on s'approche : ses actions dans les boutons, et un message d'une ligne. */
  show(v: PanelView) {
    if (v.key === this.key) return;
    this.panel.hidden = true; this.cancel = null;
    this.key = v.key; this.actions = v.actions;
    this.lights();
    // déjà lu il y a peu : on ne le répète pas, sauf s'il répond à un geste du joueur
    const now = performance.now(), answers = now - this.acted < 1500;
    if (v.tip === this.tipShown || this.quiet) return;
    if (!answers && now - (this.read.get(v.tip) ?? -1e9) < REPEAT) { if (this.tipFrom === 'object') this.closeTip(); return; }
    this.read.set(v.tip, now);
    this.tip(v.tip, v.icon, 'object', v.color);
  }
  hide() {
    if (!this.key) return;
    this.panel.hidden = true; this.key = ''; this.actions = []; this.cancel = null; this.lights();
    if (this.tipFrom === 'object') this.closeTip();
  }

  /* ----------------------------------------------- message d'une ligne */
  private tipIcon = el('i', {});
  private tipText = el('span', {});
  private tipShown = '';
  private tipFrom: 'object' | 'news' = 'news';
  private read = new Map<string, number>();
  private acted = -1e9;
  /** réglage « Masquer les messages d'aide » : restent les confirmations et les erreurs */
  private quiet = false;
  setQuiet(on: boolean) { this.quiet = on; document.body.classList.toggle('quiet', on); if (on && this.tipFrom === 'object') this.closeTip(); }
  private tip(t: string, i: TipIcon, from: 'object' | 'news', color = '') {
    this.tipFrom = from; this.tipShown = t;
    this.tipIcon.replaceChildren(icon(ICONS[i])); this.tipIcon.style.color = color;
    this.tipText.textContent = t;
    $('#tip').classList.add('on');
    clearTimeout(this.tipTimer);
    this.tipTimer = window.setTimeout(() => this.closeTip(), TIP_TIME);
  }
  closeTip() { clearTimeout(this.tipTimer); this.tipShown = ''; $('#tip').classList.remove('on'); }
  /** une nouvelle : confirmation, erreur, ou conseil (`help`) que le réglage peut masquer */
  toast(t: string, i: TipIcon = 'check', help = false) { if (!(help && this.quiet)) this.tip(t, i, 'news'); }
  /** Croix du panneau, ou Rond. */
  dismiss() { const c = this.cancel; this.hide(); if (c) c(); else this.onClose(); }
  /** Une touche de manette, clavier ou écran ; vrai si le panneau l'a prise. */
  press(k: Key): boolean {
    if (!this.key) return false;
    if (this.panel.hidden) {
      const a = this.actions.find((x) => x.key === k);
      if (a) { this.acted = performance.now(); a.run(); return true; }
      if (k !== 'cross' || !this.tipShown) return false;
      this.closeTip();
      return true;
    }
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
      if (!cleanText(area.value)) { area.focus(); this.toast('Écrivez d’abord votre vœu', 'warn'); return; }
      area.blur(); this.hide(); done(area.value, color);
    };
    const colors = el('fieldset', { class: 'swatches', 'aria-label': 'Couleur de la carte' }, ...CARD_COLORS.map((c, i) => el('label', { title: COLOR_NAMES[i] },
      el('input', { type: 'radio', name: 'card', 'aria-label': COLOR_NAMES[i], checked: i === color, change: () => { color = i; } }), el('i', { style: `--c:${c}` }))));
    this.render('!editor', w ? 'Modifier le vœu' : 'Écrire un vœu', [area, el('div', { class: 'under' }, colors, count)], [
      { key: 'cross', label: w ? 'Enregistrer' : 'Prendre la carte', short: 'OK', run: ok },
      { key: 'circle', label: 'Annuler', short: 'Annuler', run: () => { this.hide(); cancel(); } },
    ], cancel);
    if (!this.touch) area.focus();
  }
  confirm(title: string, text: string, yes: string, run: () => void) {
    this.render('!confirm', title, [el('p', { class: 'muted' }, text)], [{ key: 'square', label: yes, short: 'Oui', run: () => { this.hide(); run(); } }, { key: 'circle', label: 'Annuler', short: 'Annuler', run: () => this.dismiss() }], () => this.onClose());
  }
  inventory(name: string, carried: Wish | null, hung: Wish[]) {
    const body: Node[] = [];
    if (carried) body.push(el('p', { class: 'muted' }, 'Dans vos mains, à accrocher au sapin :'), el('blockquote', { style: `--c:${CARD_COLORS[carried.color]}` }, carried.text));
    else body.push(el('p', { class: 'muted' }, 'Vos mains sont vides. Les cartes vous attendent sur la table basse.'));
    if (hung.length) body.push(el('ul', { class: 'list' }, ...[...hung].sort((a, b) => b.at - a.at).map((w) => el('li', {}, el('i', { style: `--c:${CARD_COLORS[w.color]}` }), w.text))));
    this.render('!inventory', hung.length ? `Vœux de ${name} (${hung.length})` : `Vœux de ${name}`, body, [], () => this.onClose());
  }

  private handKey = '';
  /** ce que le joueur tient, avec « Boire » et « Ranger » */
  hand(o: { name: string; drink: boolean } | null, drink: () => void, tidy: () => void) {
    const k = o ? `${o.name}-${o.drink}` : '', box = $('#hand');
    if (k === this.handKey) return;
    this.handKey = k; box.hidden = !o;
    if (!o) return;
    box.replaceChildren(el('b', {}, o.name), ...(o.drink ? [el('button', { type: 'button', class: 'main', click: drink }, 'Boire')] : []), el('button', { type: 'button', click: tidy }, 'Ranger'));
  }

  /* ----------------------------------------------------------- réglages */
  settings(m: MenuActions, tab: Tab = 'image') {
    const s = m.settings();
    m.fitting(tab === 'tenue');
    const tabs = el('div', { class: 'tabs', role: 'tablist' }, ...([['image', 'Image'], ['tenue', 'Tenue'], ['son', 'Son'], ['meteo', 'Météo'], ['date', 'Date'], ['memoire', 'Mémoire']] as const).map(([id, t]) =>
      el('button', { type: 'button', role: 'tab', 'aria-selected': String(id === tab), click: () => this.settings(m, id) }, t)));
    const range = (label: string, value: number, min: number, max: number, set: (v: number) => void) => el('label', { class: 'field' }, el('span', {}, label), el('input', { type: 'range', min, max, step: 0.05, value, input: (e) => set(Number((e.target as HTMLInputElement).value)) }));
    const check = (label: string, on: boolean, set: (v: boolean) => void) => el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: on, change: (e) => set((e.target as HTMLInputElement).checked) }), label);
    const body: Node[] = [tabs];
    if (tab === 'image') {
      const seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'Qualité' }, ...([['auto', 'Auto'], ['leger', 'Léger'], ['moyen', 'Moyen'], ['ultra', 'Ultra']] as [Quality, string][]).map(([q, t]) =>
        el('button', { type: 'button', 'aria-pressed': String(s.quality === q), click: () => { m.change({ quality: q }); this.settings(m, 'image'); } }, t)));
      body.push(el('div', { class: 'field' }, el('span', {}, 'Qualité'), seg), el('p', { class: 'muted' }, `Niveau actuel : ${m.level()}. Le nombre de flocons change à la prochaine visite.`), check('Vue grand-angle', s.wide, (v) => m.change({ wide: v })), range('Sensibilité du regard', s.sensitivity, 0.4, 2, (v) => m.change({ sensitivity: v })), check('Masquer les messages d’aide', s.hideTips, (v) => m.change({ hideTips: v })));
      if (!installed()) body.push(canInstall() ? el('button', { type: 'button', class: 'install', click: () => void install().then((ok) => { if (ok) this.toast('Installé : cherchez l’icône bleue'); }) }, 'Installer l’application') : el('p', { class: 'muted' }, isApple() ? 'Installer : bouton Partager, puis « Sur l’écran d’accueil ».' : 'Installer : menu du navigateur, puis « Installer l’application ».'));
    } else if (tab === 'tenue') {
      body.push(wardrobe(s.look ?? DEFAULT_LOOK, (look) => m.change({ look })));
    } else if (tab === 'son') {
      body.push(range('Volume', s.volume, 0, 1, (v) => m.change({ volume: v, muted: false })), check('Couper le son', s.muted, (v) => m.change({ muted: v })), el('div', { class: 'mix' }, ...MIX_NAMES.map(([b, t]) => range(t, s.mix[b], 0, 1, (v) => m.change({ mix: { ...m.settings().mix, [b]: v } })))));
    } else if (tab === 'meteo') {
      body.push(el('div', { class: 'seg wrap', role: 'group', 'aria-label': 'Météo' }, ...(['auto', ...KINDS] as const).map((k) => el('button', { type: 'button', 'aria-pressed': String(s.weather === k), click: () => { m.change({ weather: k }); this.settings(m, 'meteo'); } }, k === 'auto' ? 'Auto' : WEATHER_NAMES[k]))), el('p', { class: 'muted' }, s.weather === 'auto' ? 'Le temps change toutes les 5 à 10 minutes.' : 'Le temps change en 20 secondes, puis reste.'));
    } else if (tab === 'date') {
      const input = el('input', { type: 'datetime-local', value: s.target.slice(0, 16), 'aria-label': 'Date et heure cible' });
      input.addEventListener('change', () => { if (input.value) { m.change({ target: `${input.value.slice(0, 16)}:00` }); this.toast('Compte à rebours mis à jour'); } });
      body.push(el('div', { class: 'field' }, el('span', {}, 'Le compte à rebours vise'), input), el('p', { class: 'muted' }, 'Heure de cet appareil.'),
        el('div', { class: 'row' }, el('button', { type: 'button', click: () => { m.change({ target: '2027-01-01T00:00:00' }); this.settings(m, 'date'); } }, 'Revenir au 1er janvier 2027')),
        check('Afficher aussi le temps en haut de l’écran', s.mini, (v) => m.change({ mini: v })));
    } else {
      const file = el('input', { type: 'file', accept: 'application/json,.json', hidden: true });
      file.addEventListener('change', () => { const f = file.files?.[0]; if (f) m.importData(f).then(() => this.toast('Sauvegarde importée'), (e: Error) => this.toast(e.message, 'warn')); });
      body.push(el('p', { class: 'muted' }, m.persistent() ? 'Vos vœux et réglages restent sur cet appareil. Exportez-les pour les garder ailleurs.' : 'Ce navigateur refuse d’enregistrer (navigation privée ?). Exportez vos vœux avant de partir.'),
        el('div', { class: 'row' }, el('button', { type: 'button', click: m.exportData }, 'Exporter'), el('button', { type: 'button', click: () => file.click() }, 'Importer'),
          el('button', { type: 'button', click: () => this.confirm('Tout effacer ?', 'Votre prénom, vos réglages et tous vos vœux seront supprimés de cet appareil.', 'Tout effacer', () => void m.clearAll()) }, 'Tout effacer')), file);
      body.push(el('p', { class: 'muted' }, 'Vos messages au chat, son nom et ses souvenirs passent par l’IA de Google. N’écrivez rien de privé.'));
      if (s.cat.name) body.push(el('p', { class: 'muted' }, s.cat.memories.length ? `${s.cat.name} se souvient de ceci :` : `${s.cat.name} n’a encore rien retenu. Écrivez-lui « souviens-toi que… ».`),
        ...(s.cat.memories.length ? [el('ul', { class: 'list' }, ...s.cat.memories.map((m) => el('li', {}, m))), el('div', { class: 'row' }, el('button', { type: 'button', click: () => { m.forget(); this.settings(m, 'memoire'); } }, 'Effacer ses souvenirs'))] : []));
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
  title(main: string | null, sub = '') {
    const e = $('#title');
    if (!main) { e.hidden = true; return; }
    if (!e.hidden) return;
    e.replaceChildren(el('div', {}, el('b', {}, main)), el('span', {}, sub));
    e.hidden = false;
  }
}
