import * as THREE from 'three';
import type { Bouton } from '../joueur/controles';
import { distanceVolume, type Volume } from '../noyau/plan';
import { ecartAngle } from '../noyau/outils';

/**
 * SYSTÈME D'INTERACTION COMMUN (réutilisé par les parties 2 et 3).
 * Un objet = un nom, une position, une emprise au sol, un panneau, des actions.
 *   systeme.ajouter({ id: 'piano', nom: 'Piano', position: () => p, panneau: () => ({ … }) })
 */
export interface Action {
  bouton: Exclude<Bouton, 'croix'>;
  libelle: string;
  /** action exécutée, ou lien ouvert dans un nouvel onglet */
  faire?: () => void;
  lien?: string;
}
export interface Panneau {
  titre: string;
  texte?: string;
  /** citation mise en valeur (vœux) */
  citation?: string;
  couleur?: string;
  actions: Action[];
}
export interface Interactif {
  id: string;
  nom: string;
  position: () => THREE.Vector3;
  /** emprise pour mesurer la distance au bord de l'objet ; sinon distance au point */
  emprise?: Volume;
  actif?: () => boolean;
  /** plus petit = prioritaire à angle égal */
  priorite?: number;
  /** fermer un membre du groupe à la main ferme aussi ses voisins (places du sapin) */
  groupe?: string;
  panneau: () => Panneau;
}
export const PORTEE_OUVERTURE = 1.2;
export const PORTEE_FERMETURE = 1.7;
const REGARD = 0.95; // demi-angle « regardé », en radians

export interface Visiteur {
  x: number;
  z: number;
  cap: number;
}
export function distanceA(o: Interactif, v: Visiteur): number {
  if (o.emprise) return distanceVolume(o.emprise, v.x, v.z);
  const p = o.position();
  return Math.hypot(p.x - v.x, p.z - v.z);
}
export function angleVers(o: Interactif, v: Visiteur): number {
  const p = o.position();
  return Math.abs(ecartAngle(v.cap, Math.atan2(p.x - v.x, p.z - v.z)));
}

/** Règles : ouverture < 1,2 m et objet regardé ; fermeture par la croix ou > 1,7 m ; un seul panneau ; réouverture après s'être éloigné. */
export class Interactions {
  private liste = new Map<string, Interactif>();
  ouvert: Interactif | null = null;
  /** panneaux fermés à la main : ne se rouvrent qu'après être reparti */
  private congedies = new Set<string>();
  suspendu = false;
  surChangement: (o: Interactif | null) => void = () => {};

  ajouter(o: Interactif): void {
    this.liste.set(o.id, o);
  }
  retirer(id: string): void {
    if (this.ouvert?.id === id) this.fermer(false);
    this.liste.delete(id);
    this.congedies.delete(id);
  }
  fermer(parJoueur = true): void {
    if (!this.ouvert) return;
    if (parJoueur) {
      this.congedies.add(this.ouvert.id);
      if (this.ouvert.groupe) for (const o of this.liste.values()) if (o.groupe === this.ouvert.groupe) this.congedies.add(o.id);
    }
    this.ouvert = null;
    this.surChangement(null);
  }
  /** Le contenu a changé (train démarré, vœu modifié…) : on redessine le panneau ouvert. */
  rafraichir(): void {
    if (this.ouvert) this.surChangement(this.ouvert);
  }
  presser(b: Bouton): boolean {
    if (!this.ouvert) return false;
    if (b === 'croix') {
      this.fermer();
      return true;
    }
    const a = this.ouvert.panneau().actions.find((q) => q.bouton === b);
    if (!a) return false;
    if (a.lien) {
      const l = document.createElement('a');
      l.href = a.lien;
      l.target = '_blank';
      l.rel = 'noopener noreferrer';
      l.click();
    }
    a.faire?.();
    return true;
  }
  maj(v: Visiteur): void {
    for (const id of this.congedies) {
      const o = this.liste.get(id);
      if (!o || distanceA(o, v) > PORTEE_FERMETURE) this.congedies.delete(id);
    }
    if (this.suspendu) {
      if (this.ouvert) this.fermer(false);
      return;
    }
    const o = this.ouvert;
    if (o && (distanceA(o, v) > PORTEE_FERMETURE || o.actif?.() === false)) this.fermer(false);
    let mieux: Interactif | null = null, score = Infinity;
    for (const c of this.liste.values()) {
      if (c.actif?.() === false || this.congedies.has(c.id)) continue;
      const d = distanceA(c, v), a = angleVers(c, v);
      if (d >= PORTEE_OUVERTURE || a > REGARD) continue;
      const s = a + d * 0.35 + (c.priorite ?? 0) - (c === this.ouvert ? 0.35 : 0);
      if (s < score) {
        score = s;
        mieux = c;
      }
    }
    if (!mieux || mieux === this.ouvert) return;
    // un seul à la fois : on ne remplace le panneau ouvert que si on ne le regarde plus
    if (this.ouvert && angleVers(this.ouvert, v) < REGARD) {
      if (score > angleVers(this.ouvert, v) + distanceA(this.ouvert, v) * 0.35 + (this.ouvert.priorite ?? 0) - 0.35) return;
    }
    this.ouvert = mieux;
    this.surChangement(mieux);
  }
}
