import { validerLook, type Look } from '../joueur/garde-robe';
import { CIBLE_DEFAUT } from './horloge';
/** Mémoire du navigateur : localStorage pour les réglages, IndexedDB pour les vœux. */
/** 1 : salon ; 2 : avatar ajouté (une sauvegarde 1 est reprise telle quelle, l'avatar reste à choisir). */
export const VERSION = 2;
/** structure de la base IndexedDB, indépendante de la version des données */
const VERSION_BASE = 1;
const CLE = 'minuit-au-salon.reglages';
const BASE = 'minuit-au-salon';

export type Qualite = 'auto' | 'leger' | 'moyen' | 'ultra';
export interface Reglages {
  version: number;
  prenom: string;
  qualite: Qualite;
  volume: number;
  muet: boolean;
  sensibilite: number;
  cible: number;
  miniCompte: boolean;
  /** avatar choisi, ou null tant que le joueur n'a pas choisi */
  look: Look | null;
}
export const REGLAGES_DEFAUT: Reglages = { version: VERSION, prenom: '', qualite: 'auto', volume: 0.7, muet: false, sensibilite: 1, cible: CIBLE_DEFAUT, miniCompte: true, look: null };

export interface Voeu {
  id: string;
  texte: string;
  couleur: string;
  auteur: string;
  cree: number;
  /** numéro d'emplacement dans le sapin, ou null si la carte est dans l'inventaire */
  emplacement: number | null;
}
export const LONGUEUR_VOEU = 140;
export const COULEURS = ['#b3202c', '#1f5a3d', '#23407a', '#c8963e', '#f3e6cf', '#5d3a6e'];
export const NB_EMPLACEMENTS = 16;

const nombre = (v: unknown, min: number, max: number, defaut: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : defaut);
export const nettoyerPrenom = (v: unknown): string => (typeof v === 'string' ? [...v.replace(/\s+/g, ' ').trim()].slice(0, 16).join('') : '');

/** Répare toute donnée abîmée ou venant d'une autre version. */
export function validerReglages(brut: unknown): Reglages {
  const r = (brut && typeof brut === 'object' ? brut : {}) as Partial<Reglages>;
  const d = REGLAGES_DEFAUT;
  return {
    version: VERSION,
    prenom: nettoyerPrenom(r.prenom),
    qualite: (['auto', 'leger', 'moyen', 'ultra'] as const).find((q) => q === r.qualite) ?? d.qualite,
    volume: nombre(r.volume, 0, 1, d.volume),
    muet: r.muet === true,
    sensibilite: nombre(r.sensibilite, 0.3, 2.5, d.sensibilite),
    cible: nombre(r.cible, Date.UTC(2020, 0, 1), Date.UTC(2100, 0, 1), d.cible),
    miniCompte: r.miniCompte !== false,
    look: validerLook(r.look),
  };
}
export function validerVoeux(brut: unknown): Voeu[] {
  if (!Array.isArray(brut)) return [];
  const pris = new Set<number>();
  const ids = new Set<string>();
  const sortie: Voeu[] = [];
  for (const b of brut as Partial<Voeu>[]) {
    if (!b || typeof b.texte !== 'string' || !b.texte.trim()) continue;
    const e = typeof b.emplacement === 'number' && Number.isInteger(b.emplacement) && b.emplacement >= 0 && b.emplacement < NB_EMPLACEMENTS && !pris.has(b.emplacement) ? b.emplacement : null;
    if (e !== null) pris.add(e);
    let id = typeof b.id === 'string' && b.id ? b.id : nouvelId();
    if (ids.has(id)) id = nouvelId();
    ids.add(id);
    sortie.push({
      id,
      texte: [...b.texte].slice(0, LONGUEUR_VOEU).join(''),
      couleur: COULEURS.includes(b.couleur ?? '') ? b.couleur! : COULEURS[0],
      auteur: nettoyerPrenom(b.auteur),
      cree: nombre(b.cree, 0, 8.64e15, Date.now()),
      emplacement: e,
    });
  }
  return sortie;
}
export const nouvelId = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function lireReglages(): Reglages {
  try {
    return validerReglages(JSON.parse(localStorage.getItem(CLE) ?? '{}'));
  } catch {
    return { ...REGLAGES_DEFAUT };
  }
}
export function ecrireReglages(r: Reglages): void {
  try {
    localStorage.setItem(CLE, JSON.stringify(r));
  } catch {
    /* navigation privée : les réglages durent le temps de la visite */
  }
}

let base: Promise<IDBDatabase | null> | null = null;
/** Repli en mémoire si IndexedDB est interdit (certaines navigations privées). */
let repli: Voeu[] = [];
export let persistant = true;
function ouvrir(): Promise<IDBDatabase | null> {
  return (base ??= new Promise((res) => {
    try {
      const q = indexedDB.open(BASE, VERSION_BASE);
      q.onupgradeneeded = () => {
        if (!q.result.objectStoreNames.contains('voeux')) q.result.createObjectStore('voeux', { keyPath: 'id' });
      };
      q.onsuccess = () => res(q.result);
      q.onerror = q.onblocked = () => {
        persistant = false;
        res(null);
      };
    } catch {
      persistant = false;
      res(null);
    }
  }));
}
const transaction = async (mode: IDBTransactionMode, faire: (s: IDBObjectStore) => IDBRequest | void): Promise<unknown> => {
  const db = await ouvrir();
  if (!db) return undefined;
  return new Promise((ok, ko) => {
    const t = db.transaction('voeux', mode);
    const q = faire(t.objectStore('voeux'));
    t.oncomplete = () => ok(q?.result);
    t.onerror = t.onabort = () => ko(t.error);
  });
};
export async function lireVoeux(): Promise<Voeu[]> {
  const r = await transaction('readonly', (s) => s.getAll());
  return persistant ? validerVoeux(r) : [...repli];
}
export async function ecrireVoeu(v: Voeu): Promise<void> {
  repli = [...repli.filter((q) => q.id !== v.id), v];
  await transaction('readwrite', (s) => s.put(v));
}
export async function supprimerVoeu(id: string): Promise<void> {
  repli = repli.filter((q) => q.id !== id);
  await transaction('readwrite', (s) => s.delete(id));
}
export async function remplacerVoeux(l: Voeu[]): Promise<void> {
  repli = [...l];
  await transaction('readwrite', (s) => {
    s.clear();
    l.forEach((v) => s.put(v));
  });
}
export async function toutEffacer(): Promise<void> {
  await remplacerVoeux([]);
  try {
    localStorage.removeItem(CLE);
  } catch {
    /* rien à effacer */
  }
}
export const exporter = (reglages: Reglages, voeux: Voeu[]): string => JSON.stringify({ application: BASE, version: VERSION, date: new Date().toISOString(), reglages, voeux }, null, 2);
export function importer(texte: string): { reglages: Reglages; voeux: Voeu[] } {
  const d = JSON.parse(texte) as { application?: string; version?: number; reglages?: unknown; voeux?: unknown };
  if (d?.application !== BASE) throw new Error('Ce fichier ne vient pas de Minuit au Salon.');
  if (typeof d.version !== 'number' || d.version > VERSION) throw new Error('Ce fichier vient d’une version plus récente du site.');
  return { reglages: validerReglages(d.reglages), voeux: validerVoeux(d.voeux) };
}
