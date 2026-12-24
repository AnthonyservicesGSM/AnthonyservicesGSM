/** Ce que le chat retient. Rangé avec les réglages, donc dans la sauvegarde aussi. */
export const CAT_NAME_MAX = 20, MEMORY_MAX = 120, MEMORIES = 10, MESSAGE_MAX = 300;
export type CatData = { name: string; memories: string[]; food: number; water: number };
export const CAT_DEFAULTS: CatData = { name: '', memories: [], food: 0.35, water: 1 };
export const tidy = (s: string, max: number) => [...s.replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim();
/** Nom du chat propre, ou vide. Une question n'est pas un nom : c'est un message écrit au mauvais endroit. */
export const catName = (s: string) => (s.includes('?') ? '' : tidy(s, CAT_NAME_MAX));
const part = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
export function sanitizeCat(raw: unknown): CatData {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    name: typeof o.name === 'string' ? catName(o.name) : '',
    memories: (Array.isArray(o.memories) ? o.memories : []).filter((m): m is string => typeof m === 'string').map((m) => tidy(m, MEMORY_MAX)).filter(Boolean).slice(-MEMORIES),
    food: part(o.food, CAT_DEFAULTS.food), water: part(o.water, CAT_DEFAULTS.water),
  };
}
/** Nouveau souvenir : pas de doublon, les plus anciens s'effacent. */
export function remember(list: string[], what: string): string[] {
  const t = tidy(what, MEMORY_MAX);
  if (!t) return list;
  return [...list.filter((m) => m.toLowerCase() !== t.toLowerCase()), t].slice(-MEMORIES);
}
