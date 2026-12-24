/** Réglages : localStorage, avec numéro de version et reprise des anciennes données. */
import { DEFAULT_TARGET, parseTarget } from './clock.ts';
import { CAT_DEFAULTS, sanitizeCat, type CatData } from '../cat/memory.ts';
import { BUSES, type Mix } from './audio.ts';
import { KINDS, type Kind } from './weather.ts';
import { sanitizeLook, type Look } from '../player/wardrobe.ts';

export const DATA_VERSION = 2; // 1 : partie 1 ; 2 : ajoute la garde-robe
export const NAME_MAX = 16;
export type Quality = 'auto' | 'leger' | 'moyen' | 'ultra';
export type Settings = {
  version: number;
  name: string;
  quality: Quality;
  /** 0 à 1 */
  volume: number;
  muted: boolean;
  target: string;
  /** 0.4 à 2 */
  sensitivity: number;
  mini: boolean;
  /** plus de messages d'aide : seulement les confirmations et les erreurs */
  hideTips: boolean;
  train: boolean;
  /** grand-angle doux de la caméra */
  wide: boolean;
  /** null tant que le visiteur n'a pas choisi son avatar (dont toutes les données de la version 1) */
  look: Look | null;
  /** le chat : son nom, ses souvenirs, ses gamelles */
  cat: CatData;
  /** volumes séparés, 0 à 1 */
  mix: Mix;
  /** temps choisi, ou « auto » */
  weather: Kind | 'auto';
};
export const MIX: Mix = { music: 0.8, steps: 0.8, fire: 0.8, weather: 0.8, cat: 0.8, kitchen: 0.8 };
export const DEFAULTS: Settings = { version: DATA_VERSION, name: '', quality: 'auto', volume: 0.7, muted: false, target: DEFAULT_TARGET, sensitivity: 1, mini: true, hideTips: false, train: true, wide: true, look: null, cat: CAT_DEFAULTS, mix: MIX, weather: 'auto' };

export const cleanName = (s: string) => [...s.replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim();
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

/** Remet d'équerre n'importe quelles données lues : jamais d'exception, jamais de valeur absurde. */
export function sanitizeSettings(raw: unknown): Settings {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    version: DATA_VERSION,
    name: typeof o.name === 'string' ? cleanName(o.name) : '',
    quality: ['auto', 'leger', 'moyen', 'ultra'].includes(o.quality as string) ? (o.quality as Quality) : 'auto',
    volume: num(o.volume, 0, 1, DEFAULTS.volume),
    muted: o.muted === true,
    target: typeof o.target === 'string' && Number.isFinite(parseTarget(o.target)) ? o.target : DEFAULTS.target,
    sensitivity: num(o.sensitivity, 0.4, 2, 1),
    mini: o.mini !== false,
    hideTips: o.hideTips === true,
    train: o.train !== false,
    wide: o.wide !== false,
    look: sanitizeLook(o.look),
    cat: sanitizeCat(o.cat),
    mix: Object.fromEntries(BUSES.map((b) => [b, num((o.mix as Mix | undefined)?.[b], 0, 1, MIX[b])])) as Mix,
    weather: KINDS.includes(o.weather as Kind) ? (o.weather as Kind) : 'auto',
  };
}

const KEY = 'salon-des-neiges';
export class Store {
  data: Settings;
  private listeners: ((s: Settings) => void)[] = [];
  constructor() {
    let raw: unknown = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* stockage illisible : valeurs par défaut */ }
    this.data = sanitizeSettings(raw);
  }
  set(patch: Partial<Settings>) {
    this.data = sanitizeSettings({ ...this.data, ...patch });
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* navigation privée : les réglages durent le temps de la visite */ }
    this.listeners.forEach((f) => f(this.data));
  }
  onChange(f: (s: Settings) => void) { this.listeners.push(f); }
  clear() {
    try { localStorage.removeItem(KEY); } catch { /* rien à effacer */ }
    this.data = { ...DEFAULTS };
    this.listeners.forEach((f) => f(this.data));
  }
}
