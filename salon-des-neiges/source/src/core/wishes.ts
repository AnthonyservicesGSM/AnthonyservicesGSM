/** Vœux : modèle, règles et mémoire (IndexedDB). Sans dépendance à la 3D. */
import { sanitizeSettings, DATA_VERSION, type Settings } from './store.ts';

export const WISH_MAX = 140;
export const SLOTS = 28;
export const CARD_COLORS = ['#fff0d4', '#e23b3b', '#1f8a55', '#ffc94a', '#0b3cf5', '#ff5fa2'] as const;
/** slot = -1 : la carte est dans la main du joueur */
export type Wish = { id: string; text: string; color: number; slot: number; at: number };

export const cleanText = (s: string) => [...s.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim()].slice(0, WISH_MAX).join('');
export function sanitizeWishes(raw: unknown): Wish[] {
  if (!Array.isArray(raw)) return [];
  const used = new Set<number>(), ids = new Set<string>(), out: Wish[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const text = typeof o.text === 'string' ? cleanText(o.text) : '';
    const slot = Number.isInteger(o.slot) ? (o.slot as number) : NaN;
    if (!text || !(slot >= -1 && slot < SLOTS) || used.has(slot)) continue;
    let id = typeof o.id === 'string' && o.id ? o.id.slice(0, 64) : `v${out.length}`;
    while (ids.has(id)) id += '_';
    used.add(slot); ids.add(id);
    out.push({ id, text, slot, color: Number.isInteger(o.color) && (o.color as number) >= 0 && (o.color as number) < CARD_COLORS.length ? (o.color as number) : 0, at: typeof o.at === 'number' ? o.at : 0 });
  }
  return out;
}

export type Backup = { app: 'salon-des-neiges'; version: number; exportedAt: string; settings: Settings; wishes: Wish[] };
export const makeBackup = (settings: Settings, wishes: Wish[], now: number): Backup => ({ app: 'salon-des-neiges', version: DATA_VERSION, exportedAt: new Date(now).toISOString(), settings, wishes });
/** Lit une sauvegarde ; lève une erreur en français si le fichier ne convient pas. */
export function readBackup(text: string): { settings: Settings; wishes: Wish[] } {
  let o: Record<string, unknown>;
  try { o = JSON.parse(text); } catch { throw new Error('Ce fichier n’est pas une sauvegarde lisible.'); }
  if (!o || o.app !== 'salon-des-neiges') throw new Error('Ce fichier ne vient pas du Salon des Neiges.');
  if (typeof o.version !== 'number' || o.version > DATA_VERSION) throw new Error('Cette sauvegarde vient d’une version plus récente du site.');
  return { settings: sanitizeSettings(o.settings), wishes: sanitizeWishes(o.wishes) };
}

const req = <T>(r: IDBRequest<T>) => new Promise<T>((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
export class WishBook {
  list: Wish[] = [];
  /** faux si le navigateur refuse d'enregistrer (navigation privée) */
  persistent = false;
  private db: IDBDatabase | null = null;
  private listeners: (() => void)[] = [];

  async open() {
    try {
      const r = indexedDB.open('salon-des-neiges', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('wishes', { keyPath: 'id' }); };
      this.db = await req(r);
      this.list = sanitizeWishes(await req(this.db.transaction('wishes').objectStore('wishes').getAll()));
      this.persistent = true;
    } catch { this.db = null; }
    this.changed();
  }
  onChange(f: () => void) { this.listeners.push(f); }
  private changed() { this.listeners.forEach((f) => f()); }
  private async write(f: (s: IDBObjectStore) => void) {
    if (!this.db) return;
    const t = this.db.transaction('wishes', 'readwrite');
    f(t.objectStore('wishes'));
    await new Promise<void>((ok, ko) => { t.oncomplete = () => ok(); t.onerror = () => ko(t.error); t.onabort = () => ko(t.error); });
  }
  get carried() { return this.list.find((w) => w.slot === -1) ?? null; }
  get hung() { return this.list.filter((w) => w.slot >= 0); }
  freeSlots() { const u = new Set(this.list.map((w) => w.slot)); return Array.from({ length: SLOTS }, (_, i) => i).filter((i) => !u.has(i)); }

  /** Écrit une nouvelle carte, aussitôt dans la main. */
  async create(text: string, color: number, now: number) {
    const t = cleanText(text);
    if (!t || this.carried || !this.freeSlots().length) return null;
    const w: Wish = { id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`, text: t, color, slot: -1, at: now };
    this.list.push(w);
    await this.save(w);
    return w;
  }
  async hang(slot: number) {
    const w = this.carried;
    if (!w || !this.freeSlots().includes(slot)) return false;
    w.slot = slot;
    await this.save(w);
    return true;
  }
  async edit(id: string, text: string, color: number) {
    const w = this.list.find((k) => k.id === id), t = cleanText(text);
    if (!w || !t) return;
    Object.assign(w, { text: t, color });
    await this.save(w);
  }
  async remove(id: string) {
    this.list = this.list.filter((w) => w.id !== id);
    this.changed();
    await this.write((s) => s.delete(id));
  }
  async replaceAll(list: Wish[]) {
    this.list = sanitizeWishes(list);
    this.changed();
    await this.write((s) => { s.clear(); this.list.forEach((w) => s.put(w)); });
  }
  private async save(w: Wish) { this.changed(); await this.write((s) => s.put({ ...w })); }
}
