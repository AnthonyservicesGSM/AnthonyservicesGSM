/** GARDE-ROBE — les choix proposés au joueur. Les identifiants correspondent aux fichiers de assets/avatars/. */
export type Sexe = 'femme' | 'homme';
export const PEAUX = [
  { id: 'ebene', nom: 'Ébène', couleur: '#5b3524' },
  { id: 'brun', nom: 'Brun', couleur: '#8d5a3e' },
  { id: 'dore', nom: 'Doré', couleur: '#c99874' },
  { id: 'clair', nom: 'Clair', couleur: '#e9c4aa' },
] as const;
export type Peau = (typeof PEAUX)[number]['id'];
export interface Look {
  sexe: Sexe;
  peau: Peau;
  /** 1 à 3 */
  cheveux: number;
  tenue: number;
  /** 0 = le bas de la tenue ; 1 à 3 = un short */
  short: number;
  chaussures: number;
  combinaison: boolean;
}
interface Choix {
  cheveux: [string, string, string];
  tenue: [string, string, string];
  short: [string, string, string, string];
  chaussures: [string, string, string];
}
export const CHOIX: Record<Sexe, Choix> = {
  femme: {
    cheveux: ['Longs', 'Chignon', 'Afro'],
    tenue: ['Pull de Noël', 'Chemisier', 'Tailleur'],
    short: ['Sans', 'En jean', 'Bordeaux', 'Cycliste'],
    chaussures: ['Baskets', 'Mocassins', 'Derbies'],
  },
  homme: {
    cheveux: ['Courts', 'Afro', 'En arrière'],
    tenue: ['Pull de Noël', 'Veste', 'Costume'],
    short: ['Sans', 'En jean', 'Chino', 'De sport'],
    chaussures: ['Baskets', 'Derbies cuir', 'Derbies noires'],
  },
};
export const LOOKS_DEFAUT: Record<Sexe, Look> = {
  femme: { sexe: 'femme', peau: 'brun', cheveux: 1, tenue: 1, short: 0, chaussures: 1, combinaison: false },
  homme: { sexe: 'homme', peau: 'ebene', cheveux: 1, tenue: 1, short: 0, chaussures: 1, combinaison: false },
};

/** Répare un choix abîmé ; null si le joueur n'a jamais choisi d'avatar (sauvegarde de la partie 1). */
export function validerLook(brut: unknown): Look | null {
  if (!brut || typeof brut !== 'object') return null;
  const b = brut as Partial<Look>;
  if (b.sexe !== 'femme' && b.sexe !== 'homme') return null;
  const d = LOOKS_DEFAUT[b.sexe];
  const n = (v: unknown, min: number, defaut: number) => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= 3 ? v : defaut);
  return {
    sexe: b.sexe,
    peau: PEAUX.find((p) => p.id === b.peau)?.id ?? d.peau,
    cheveux: n(b.cheveux, 1, d.cheveux),
    tenue: n(b.tenue, 1, d.tenue),
    short: n(b.short, 0, d.short),
    chaussures: n(b.chaussures, 1, d.chaussures),
    combinaison: b.combinaison === true,
  };
}
/** Pièces portées, dans l'ordre d'habillage. La combinaison remplace tout sauf la coiffure. */
export function pieces(l: Look): string[] {
  const c = `cheveux-${l.cheveux}`;
  if (l.combinaison) return [c, 'combinaison'];
  return [c, `chaussures-${l.chaussures}`, l.short ? `short-${l.short}` : `bas-${l.tenue}`, `haut-${l.tenue}`];
}
/** Un bit par pièce : même ordre que dans outils/construire-avatars.mjs. */
export const BITS = ['haut-1', 'haut-2', 'haut-3', 'bas-1', 'bas-2', 'bas-3', 'short-1', 'short-2', 'short-3', 'chaussures-1', 'chaussures-2', 'chaussures-3', 'combinaison'];
export const masque = (portees: string[]): number => portees.reduce((m, p) => (BITS.includes(p) ? m | (1 << BITS.indexOf(p)) : m), 0);
