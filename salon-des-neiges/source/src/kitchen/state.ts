/** Règles de la cuisine : qui est où, la recette, le distributeur. Sans 3D, donc vérifiable. */
import { byId, DISPENSER } from '../world/layout.ts';

export type StoreId = 'pantry' | 'sweets' | 'cups' | 'drawers' | 'fridge';
export type ItemId = 'cup-blue' | 'cup-pink' | 'cup-gold' | 'choco' | 'milk' | 'sugar' | 'marsh' | 'catfood' | 'carrots' | 'buttons' | 'scarf' | 'hat';
export type Ingredient = 'choco' | 'milk' | 'sugar' | 'marsh';
type Info = { name: string; /** « le lait », « une tasse » */ the: string; store: StoreId };
export const ITEMS: Record<ItemId, Info> = {
  'cup-blue': { name: 'Tasse bleue', the: 'la tasse bleue', store: 'cups' }, 'cup-pink': { name: 'Tasse rose', the: 'la tasse rose', store: 'cups' }, 'cup-gold': { name: 'Tasse jaune', the: 'la tasse jaune', store: 'cups' },
  choco: { name: 'Chocolat', the: 'le chocolat', store: 'sweets' }, sugar: { name: 'Sucre', the: 'le sucre', store: 'sweets' }, marsh: { name: 'Guimauves', the: 'les guimauves', store: 'sweets' },
  milk: { name: 'Lait', the: 'le lait', store: 'fridge' }, carrots: { name: 'Carottes', the: 'les carottes', store: 'fridge' },
  catfood: { name: 'Croquettes', the: 'les croquettes', store: 'pantry' },
  buttons: { name: 'Boutons', the: 'les boutons', store: 'drawers' }, scarf: { name: 'Écharpe', the: 'l’écharpe', store: 'drawers' }, hat: { name: 'Chapeau', the: 'le chapeau', store: 'drawers' },
};
export const IDS = Object.keys(ITEMS) as ItemId[];
export const STORE_NAMES: Record<StoreId, string> = { pantry: 'Placard du bas', sweets: 'Placard à douceurs', cups: 'Placard à tasses', drawers: 'Tiroirs', fridge: 'Réfrigérateur' };
export const ADDS: Record<Ingredient, string> = { choco: 'du chocolat', milk: 'du lait', sugar: 'du sucre', marsh: 'des guimauves' };
export const BREW = 8, SIPS = 4;
export const isCup = (i: ItemId | null): i is 'cup-blue' | 'cup-pink' | 'cup-gold' => !!i && i.startsWith('cup');
export const isAdd = (i: ItemId | null): i is Ingredient => i === 'choco' || i === 'milk' || i === 'sugar' || i === 'marsh';
/** endroits où poser : plan de travail de part et d'autre du distributeur, puis îlot */
const isle = byId('island');
export type Spot = { x: number; y: number; z: number; on: 'top' | 'island' };
export const SPOTS: Spot[] = [
  ...[1.95, 1.28, 2.13, 1.1].map((z, i) => ({ x: i < 2 ? 9.62 : 9.8, y: 0.921, z, on: 'top' as const })),
  ...[1.6, 1.25, 1.95, 0.92, 2.28].map((z) => ({ x: isle.x + 0.12, y: 0.921, z, on: 'island' as const })),
];
export type Where = { at: 'store' } | { at: 'hand' } | { at: 'machine' } | { at: 'spot'; spot: number };
export type Cup = { adds: Ingredient[]; /** 0 : vide, 1 : pleine */ level: number };

export class KitchenState {
  where = Object.fromEntries(IDS.map((i) => [i, { at: 'store' }])) as Record<ItemId, Where>;
  cups = { 'cup-blue': { adds: [], level: 0 }, 'cup-pink': { adds: [], level: 0 }, 'cup-gold': { adds: [], level: 0 } } as Record<'cup-blue' | 'cup-pink' | 'cup-gold', Cup>;
  open: StoreId | null = null;
  /** secondes restantes ; 0 : à l'arrêt */
  left = 0;
  onDone: () => void = () => {};
  private find(f: (w: Where) => boolean) { return IDS.find((i) => f(this.where[i])) ?? null; }
  get hand() { return this.find((w) => w.at === 'hand'); }
  get onMachine() { const i = this.find((w) => w.at === 'machine'); return isCup(i) ? i : null; }
  inStore(s: StoreId) { return IDS.filter((i) => ITEMS[i].store === s && this.where[i].at === 'store'); }
  onSpots(on: Spot['on']) { return IDS.filter((i) => { const w = this.where[i]; return w.at === 'spot' && SPOTS[w.spot].on === on; }); }
  get handCup(): Cup | null { const h = this.hand; return isCup(h) ? this.cups[h] : null; }

  /** prend un objet : une seule chose à la fois, et pas pendant la préparation */
  take(i: ItemId) {
    const w = this.where[i];
    if (this.hand || w.at === 'hand' || (w.at === 'machine' && this.left > 0) || (w.at === 'store' && this.open !== ITEMS[i].store)) return false;
    this.where[i] = { at: 'hand' };
    return true;
  }
  /** remet à sa place ; une tasse rangée ressort propre */
  tidy() {
    const h = this.hand;
    if (!h) return null;
    if (isCup(h)) this.cups[h] = { adds: [], level: 0 };
    this.where[h] = { at: 'store' };
    return h;
  }
  freeSpot(on: Spot['on'], z: number) {
    const used = new Set(IDS.map((i) => this.where[i]).map((w) => (w.at === 'spot' ? w.spot : -1)));
    return SPOTS.map((s, i) => ({ i, d: Math.abs(s.z - z) + s.x * 0, ok: s.on === on && !used.has(i) })).filter((s) => s.ok).sort((a, b) => (on === 'top' ? a.i - b.i : a.d - b.d))[0]?.i ?? -1;
  }
  putDown(on: Spot['on'], z = 0) {
    const h = this.hand, spot = this.freeSpot(on, z);
    if (!h || spot < 0) return false;
    this.where[h] = { at: 'spot', spot };
    return true;
  }
  /* -------------------------------------------------------- distributeur */
  setCup() { const h = this.hand; if (!isCup(h) || this.onMachine) return false; this.where[h] = { at: 'machine' }; return true; }
  canPour() { const h = this.hand, c = this.onMachine; return isAdd(h) && !!c && this.left <= 0 && !this.cups[c].adds.includes(h) && (this.cups[c].level === 0 || h === 'marsh'); }
  pour() { const h = this.hand, c = this.onMachine; if (!this.canPour() || !isAdd(h) || !c) return false; this.cups[c].adds = [...this.cups[c].adds, h]; return true; }
  /** ce qui manque avant d'appuyer sur le bouton */
  missing(): Ingredient[] { const c = this.onMachine; return c ? (['choco', 'milk'] as const).filter((i) => !this.cups[c].adds.includes(i)) : []; }
  get ready() { const c = this.onMachine; return !!c && this.left <= 0 && this.cups[c].level === 0 && !this.missing().length; }
  press() { if (!this.ready) return false; this.left = BREW; return true; }
  update(dt: number) {
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left > 0) return;
    this.left = 0;
    const c = this.onMachine;
    if (c) this.cups[c].level = 1;
    this.onDone();
  }
  /** part déjà versée, 0 à 1, pendant la préparation */
  get pouring() { return this.left > 0 ? 1 - this.left / BREW : 0; }
  sip() { const c = this.handCup; if (!c || c.level <= 0) return false; c.level = Math.max(0, Math.round((c.level - 1 / SIPS) * 100) / 100); if (c.level === 0) c.adds = []; return true; }
}
export const MOUTH = { x: DISPENSER.x - 0.13, y: DISPENSER.y + 0.032, z: DISPENSER.z };
