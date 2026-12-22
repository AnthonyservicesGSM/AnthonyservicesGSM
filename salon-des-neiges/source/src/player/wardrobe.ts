/** Garde-robe : tout ce qu'un avatar peut porter. Aucune dépendance à la 3D. */
export type Gender = 'femme' | 'homme';
export type Choice = { id: string; label: string };
export const GENDERS: readonly Gender[] = ['femme', 'homme'];
export const HAIRS = {
  femme: [{ id: 'afro', label: 'Afro' }, { id: 'carre', label: 'Carré' }, { id: 'queue', label: 'Queue de cheval' }],
  homme: [{ id: 'afro', label: 'Afro' }, { id: 'court', label: 'Court' }, { id: 'meches', label: 'Mèches' }],
} as const satisfies Record<Gender, readonly Choice[]>;
export const TOPS = {
  femme: [{ id: 'pull', label: 'Pull en laine' }, { id: 'chemise', label: 'Chemise rayée' }, { id: 'tee', label: 'Tee-shirt' }],
  homme: [{ id: 'pull', label: 'Pull en laine' }, { id: 'chemise', label: 'Chemise rayée' }, { id: 'polo', label: 'Polo' }],
} as const satisfies Record<Gender, readonly Choice[]>;
export const SHORTS = {
  femme: [{ id: 'jean', label: 'Jean clair' }, { id: 'marine', label: 'Jean brut' }, { id: 'bermuda', label: 'Bermuda' }],
  homme: [{ id: 'jean', label: 'Jean' }, { id: 'chino', label: 'Chino' }, { id: 'cargo', label: 'Cargo' }],
} as const satisfies Record<Gender, readonly Choice[]>;
export const SHOES = {
  femme: [{ id: 'baskets', label: 'Baskets' }, { id: 'bottines', label: 'Bottines' }, { id: 'babies', label: 'Babies' }],
  homme: [{ id: 'baskets', label: 'Baskets' }, { id: 'cuir', label: 'Cuir' }, { id: 'bottines', label: 'Bottines' }],
} as const satisfies Record<Gender, readonly Choice[]>;
/** Teints de peau, et la source de leur texture. */
export const SKINS = [{ id: 'ebene', label: 'Foncé', source: 'african', swatch: '#5c3a2a' }, { id: 'miel', label: 'Mat', source: 'asian', swatch: '#c1936f' }, { id: 'ivoire', label: 'Clair', source: 'caucasian', swatch: '#e2b79c' }] as const;
/** Ordre des bits du masque « ce vêtement cache ce sommet » écrit dans les fichiers 3D. */
export const HIDE_ORDER = ['top:0', 'top:1', 'top:2', 'shorts:0', 'shorts:1', 'shorts:2', 'shoes:0', 'shoes:1', 'shoes:2', 'suit:0'] as const;
export const CLIPS = ['idle', 'walk', 'run', 'sit', 'sitdown', 'carry', 'pick', 'put', 'drink', 'stroke'] as const;

/* ------------------------------------------------------------ choix du visiteur */
export type Outfit = { hair: string; top: string; shorts: string; shoes: string };
/** Les deux tenues sont gardées : passer de l'une à l'autre ne perd rien. */
export type Look = { gender: Gender; skin: string; suit: boolean } & Record<Gender, Outfit>;
export const SLOTS_OF = { hair: HAIRS, top: TOPS, shorts: SHORTS, shoes: SHOES } as const;
export type Slot = keyof typeof SLOTS_OF;
export const SLOT_NAMES: Record<Slot, string> = { hair: 'Cheveux', top: 'Haut', shorts: 'Short', shoes: 'Chaussures' };
export const SLOT_KEYS = Object.keys(SLOTS_OF) as Slot[];
const first = (g: Gender): Outfit => ({ hair: HAIRS[g][0].id, top: TOPS[g][0].id, shorts: SHORTS[g][0].id, shoes: SHOES[g][0].id });
export const DEFAULT_LOOK: Look = { gender: 'femme', skin: SKINS[0].id, suit: false, femme: first('femme'), homme: first('homme') };

const pick = (list: readonly Choice[], v: unknown) => (list.some((o) => o.id === v) ? (v as string) : list[0].id);
/** Relit une tenue enregistrée ; null si le visiteur n'a encore rien choisi. */
export function sanitizeLook(raw: unknown): Look | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (!GENDERS.includes(o.gender as Gender)) return null;
  const outfit = (g: Gender): Outfit => {
    const s = (o[g] && typeof o[g] === 'object' ? o[g] : {}) as Record<string, unknown>;
    return { hair: pick(HAIRS[g], s.hair), top: pick(TOPS[g], s.top), shorts: pick(SHORTS[g], s.shorts), shoes: pick(SHOES[g], s.shoes) };
  };
  return { gender: o.gender as Gender, skin: pick(SKINS, o.skin), suit: o.suit === true, femme: outfit('femme'), homme: outfit('homme') };
}
/** Pièces 3D à montrer, et masque des bouts de peau à cacher dessous. */
export function worn(l: Look): { parts: string[]; mask: number } {
  const o = l[l.gender], parts = ['corps', 'visage', `hair:${o.hair}`];
  if (l.suit) return { parts: [...parts, 'suit:froid', 'suit-boots:froid', 'suit-extra:froid'], mask: 1 << HIDE_ORDER.indexOf('suit:0') };
  let mask = 0;
  for (const s of ['top', 'shorts', 'shoes'] as const) {
    parts.push(`${s}:${o[s]}`);
    mask |= 1 << HIDE_ORDER.indexOf(`${s}:${SLOTS_OF[s][l.gender].findIndex((c) => c.id === o[s])}` as never);
  }
  return { parts, mask };
}
/** Texture de chaque pièce (dans media/avatar/), ou null si elle est peinte dans le modèle. */
export function textureOf(part: string, l: Look): string | null {
  if (part === 'corps') return `${l.gender}-peau-${l.skin}`;
  if (part === 'suit-extra:froid') return null;
  if (part === 'suit-boots:froid') return 'bottes-froid';
  return `${l.gender}-${part.includes(':') ? part.split(':')[1] : part}`;
}
