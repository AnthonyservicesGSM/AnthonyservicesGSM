import { existsSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Interactions, type Interactif } from '../src/interactions/interactions';
import { anneeFetee, calculerReste, CIBLE_DEFAUT, debutAnneau, Horloge, joursAvant } from '../src/noyau/horloge';
import { COULEURS, exporter, importer, nettoyerPrenom, REGLAGES_DEFAUT, validerReglages, validerVoeux } from '../src/noyau/memoire';
import { BITS, CHOIX, LOOKS_DEFAUT, masque, pieces, validerLook } from '../src/joueur/garde-robe';
import { famillesVisibles, prochaineFamille } from '../src/sapin/familles';

const J = 86400000;
describe('compte à rebours', () => {
  it('vise le 1er janvier 2027 à minuit, heure locale', () => {
    const d = new Date(CIBLE_DEFAUT);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()]).toEqual([2027, 0, 1, 0, 0, 0]);
    expect(anneeFetee(CIBLE_DEFAUT)).toBe(2027);
  });
  it('affiche cible moins maintenant, sans dérive', () => {
    expect(calculerReste(CIBLE_DEFAUT, CIBLE_DEFAUT - (3 * J + 4 * 3600e3 + 5 * 60e3 + 6e3))).toMatchObject({ jours: 3, heures: 4, minutes: 5, secondes: 6, termine: false });
    expect(calculerReste(CIBLE_DEFAUT, CIBLE_DEFAUT - 1)).toMatchObject({ jours: 0, secondes: 1, termine: false });
    expect(calculerReste(CIBLE_DEFAUT, CIBLE_DEFAUT)).toMatchObject({ jours: 0, heures: 0, minutes: 0, secondes: 0, termine: true, progression: 1 });
  });
  it('reste exact après une longue veille', () => {
    const h = new Horloge(true);
    h.simuler(CIBLE_DEFAUT - 10 * 3600e3);
    const avant = h.reste().total;
    h.decalage += 7 * 3600e3; // l'appareil a dormi 7 heures
    expect(Math.abs(avant - h.reste().total - 7 * 3600e3)).toBeLessThan(50);
  });
  it('remplit l’anneau à partir du 1er décembre 2026', () => {
    expect(debutAnneau(CIBLE_DEFAUT)).toBe(new Date(2026, 11, 1).getTime());
    expect(calculerReste(CIBLE_DEFAUT, debutAnneau(CIBLE_DEFAUT)).progression).toBe(0);
    expect(calculerReste(CIBLE_DEFAUT, new Date(2026, 11, 16, 12).getTime()).progression).toBeCloseTo(0.5, 2);
  });
  it('ignore la simulation hors du mode test', () => {
    const h = new Horloge(false);
    h.simuler(0);
    expect(h.decalage).toBe(0);
  });
});
describe('décorations du sapin', () => {
  it('ajoute exactement une famille par jour pendant les 10 derniers jours', () => {
    expect(famillesVisibles(11)).toEqual([]);
    for (let j = 10; j >= 1; j--) expect(famillesVisibles(j)).toHaveLength(11 - j);
  });
  it('garde l’étoile éteinte jusqu’à minuit', () => {
    expect(famillesVisibles(joursAvant(CIBLE_DEFAUT, CIBLE_DEFAUT - 1))).not.toContain('etoile');
    expect(famillesVisibles(joursAvant(CIBLE_DEFAUT, CIBLE_DEFAUT))).toEqual(expect.arrayContaining(['etoile', 'cristal']));
  });
  it('annonce la prochaine famille', () => {
    expect(prochaineFamille(10)).toMatchObject({ nom: 'Boules rouges', dans: 1 });
    expect(prochaineFamille(0)).toBeNull();
  });
});
describe('mémoire', () => {
  it('nettoie le prénom (16 caractères au plus)', () => {
    expect(nettoyerPrenom('  Jean   Paul ')).toBe('Jean Paul');
    expect([...nettoyerPrenom('é'.repeat(40))]).toHaveLength(16);
  });
  it('répare des réglages abîmés', () => {
    expect(validerReglages(null)).toEqual(REGLAGES_DEFAUT);
    expect(validerReglages({ volume: 9, qualite: 'x', cible: 'demain' })).toMatchObject({ volume: 1, qualite: 'auto', cible: CIBLE_DEFAUT });
  });
  it('n’attribue jamais deux vœux à la même place et coupe à 140', () => {
    const v = validerVoeux([{ id: 'a', texte: 'x'.repeat(300), emplacement: 3, couleur: COULEURS[1] }, { id: 'a', texte: 'b', emplacement: 3 }, { texte: '  ' }, 5]);
    expect(v).toHaveLength(2);
    expect(v[0].texte).toHaveLength(140);
    expect(v.map((q) => q.emplacement)).toEqual([3, null]);
    expect(v[0].id).not.toBe(v[1].id);
  });
  it('exporte puis importe à l’identique, et refuse un autre fichier', () => {
    const v = validerVoeux([{ id: 'a', texte: 'Santé', emplacement: 0, couleur: COULEURS[2], auteur: 'Teddy', cree: 5 }]);
    const r = { ...REGLAGES_DEFAUT, prenom: 'Teddy' };
    expect(importer(exporter(r, v))).toEqual({ reglages: r, voeux: v });
    expect(() => importer('{"a":1}')).toThrow();
    expect(() => importer('{"application":"minuit-au-salon","version":99}')).toThrow();
  });
});
describe('avatar', () => {
  it('propose 3 coiffures, 3 tenues, 3 shorts, 3 chaussures par personnage, et chaque fichier existe', () => {
    for (const s of ['femme', 'homme'] as const) {
      expect([CHOIX[s].cheveux.length, CHOIX[s].tenue.length, CHOIX[s].short.length - 1, CHOIX[s].chaussures.length]).toEqual([3, 3, 3, 3]);
      for (const n of ['corps', ...BITS, 'cheveux-1', 'cheveux-2', 'cheveux-3']) expect(existsSync(`public/assets/avatars/${s}/${n}.glb`), `${s}/${n}`).toBe(true);
    }
  });
  it('un short remplace le pantalon, la combinaison remplace tout', () => {
    const l = LOOKS_DEFAUT.femme;
    expect(pieces(l)).toEqual(['cheveux-1', 'chaussures-1', 'bas-1', 'haut-1']);
    expect(pieces({ ...l, short: 2, tenue: 3 })).toEqual(['cheveux-1', 'chaussures-1', 'short-2', 'haut-3']);
    expect(pieces({ ...l, short: 2, combinaison: true })).toEqual(['cheveux-1', 'combinaison']);
    expect(masque(['cheveux-1', 'haut-1', 'combinaison'])).toBe(1 | (1 << 12));
  });
  it('répare un choix abîmé', () => {
    expect(validerLook(undefined)).toBeNull();
    expect(validerLook({ sexe: 'robot' })).toBeNull();
    expect(validerLook({ sexe: 'homme', cheveux: 9, short: 0, tenue: '2', peau: 'bleu' })).toEqual(LOOKS_DEFAUT.homme);
  });
  it('reprend une sauvegarde de la partie 1 sans rien perdre', () => {
    const ancien = JSON.stringify({ application: 'minuit-au-salon', version: 1, reglages: { version: 1, prenom: 'Teddy', volume: 0.3 }, voeux: [{ id: 'a', texte: 'Santé', emplacement: 4 }] });
    const d = importer(ancien);
    expect(d.reglages).toMatchObject({ version: 2, prenom: 'Teddy', volume: 0.3, look: null });
    expect(d.voeux[0]).toMatchObject({ texte: 'Santé', emplacement: 4 });
  });
});
describe('panneaux', () => {
  const faire = () => {
    const s = new Interactions();
    const o = (id: string, x: number, z: number): Interactif => ({ id, nom: id, position: () => new THREE.Vector3(x, 0, z), panneau: () => ({ titre: id, actions: [] }) });
    s.ajouter(o('a', 0, -2));
    s.ajouter(o('b', 0.9, -2));
    return s;
  };
  const N = Math.PI; // regard vers le nord
  it('ouvre à moins de 1,2 m et seulement si on regarde', () => {
    const s = faire();
    s.maj({ x: 0, z: -0.7, cap: N });
    expect(s.ouvert).toBeNull();
    s.maj({ x: 0, z: -0.9, cap: 0 });
    expect(s.ouvert).toBeNull();
    s.maj({ x: 0, z: -0.9, cap: N });
    expect(s.ouvert?.id).toBe('a');
  });
  it('se ferme au-delà de 1,7 m', () => {
    const s = faire();
    s.maj({ x: 0, z: -0.9, cap: N });
    s.maj({ x: 0, z: -0.35, cap: N });
    expect(s.ouvert?.id).toBe('a');
    s.maj({ x: 0, z: -0.25, cap: N });
    expect(s.ouvert).toBeNull();
  });
  it('ne se rouvre qu’après s’être éloigné', () => {
    const s = faire();
    s.retirer('b');
    s.maj({ x: 0, z: -0.9, cap: N });
    expect(s.presser('croix')).toBe(true);
    for (let i = 0; i < 20; i++) s.maj({ x: 0, z: -1, cap: N });
    expect(s.ouvert).toBeNull();
    s.maj({ x: 0, z: 0, cap: N });
    s.maj({ x: 0, z: -0.9, cap: N });
    expect(s.ouvert?.id).toBe('a');
  });
  it('n’ouvre qu’un panneau à la fois', () => {
    const s = faire();
    const vus: (string | null)[] = [];
    s.surChangement = (o) => vus.push(o?.id ?? null);
    for (let i = 0; i < 10; i++) s.maj({ x: 0.1 + i * 0.08, z: -1.1, cap: N });
    expect(s.ouvert?.id).toBe('b');
    expect(vus).toEqual(['a', 'b']);
  });
});
