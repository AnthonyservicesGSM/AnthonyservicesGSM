import * as THREE from 'three';
import { DEPART } from '../noyau/plan';
import { amortir, doux, ecartAngle } from '../noyau/outils';
import type { Avatar } from './avatar';
import type { Physique } from './physique';

const MARCHE = 1.75, COURSE = 3.7;
/** pas d'approche avant un geste : vitesse, et distance à laquelle la main atteint l'objet */
const PAS = 1.3, PORTEE = 0.56;
export class Joueur {
  readonly pos = new THREE.Vector3(DEPART.x, 0, DEPART.z);
  /** cap : 0 = vers +Z ; π = vers le nord */
  cap = Math.PI;
  vitesse = 0;
  assis = false;
  private transition: { t: number; de: THREE.Vector3; a: THREE.Vector3; cap0: number; cap1: number; duree: number } | null = null;
  private approche: { cible: THREE.Vector3; t: number; bloque: boolean; puis: () => void } | null = null;
  private retour = new THREE.Vector3();
  private dernierPas = 0;
  surPas: (course: boolean) => void = () => {};
  constructor(readonly avatar: Avatar, private physique: Physique) {
    physique.teleporter(this.pos.x, this.pos.z);
  }
  get enTransition(): boolean {
    return !!this.transition || !!this.approche;
  }
  private aller(a: THREE.Vector3, cap: number, duree: number): void {
    this.transition = { t: 0, duree, de: this.pos.clone(), a: a.clone(), cap0: this.cap, cap1: this.cap + ecartAngle(this.cap, cap) };
  }
  sAsseoir(place: THREE.Vector3, cap: number): void {
    if (this.assis || this.enTransition) return;
    this.retour.copy(this.pos);
    this.assis = true;
    this.aller(place, cap, 0.95);
    this.avatar.geste('s-asseoir');
  }
  seLever(): void {
    if (!this.assis || this.transition) return;
    this.assis = false;
    this.aller(this.retour, this.cap, 0.85);
    this.avatar.geste('se-lever');
  }
  /** Se tourne vers un objet et fait le pas qui manque pour l'avoir à portée de main, puis appelle « puis ». */
  approcher(cible: THREE.Vector3, puis: () => void): void {
    if (this.assis || this.enTransition) return;
    this.approche = { cible: cible.clone(), t: 0, bloque: false, puis };
  }
  /** Remet le joueur au départ (utilisé par les tests et « Tout effacer »). */
  placer(x: number, z: number, cap = this.cap): void {
    this.pos.set(x, 0, z);
    this.cap = cap;
    this.assis = false;
    this.transition = null;
    this.approche = null;
    this.vitesse = 0;
    this.avatar.arreter();
    this.physique.teleporter(x, z);
  }
  maj(dt: number, axe: { x: number; y: number }, course: boolean, lacet: number): void {
    if (this.transition) {
      const q = this.transition;
      q.t = Math.min(1, q.t + dt / q.duree);
      this.pos.lerpVectors(q.de, q.a, doux(q.t));
      this.cap = q.cap0 + (q.cap1 - q.cap0) * doux(q.t);
      this.vitesse = 0;
      if (q.t >= 1) {
        this.transition = null;
        if (!this.assis) this.physique.teleporter(this.pos.x, this.pos.z);
      }
    } else if (this.approche) {
      const q = this.approche, x = q.cible.x - this.pos.x, z = q.cible.z - this.pos.z, loin = Math.hypot(x, z) - PORTEE;
      const ecart = ecartAngle(this.cap, Math.atan2(x, z));
      q.t += dt;
      this.cap += ecart * (1 - Math.exp(-14 * dt));
      const avance = loin > 0.02 && !q.bloque;
      this.vitesse = amortir(this.vitesse, avance ? PAS : 0, 14, dt);
      if (avance && dt > 0) {
        const pas = Math.min(loin, PAS * dt), k = pas / (loin + PORTEE);
        const r = this.physique.deplacer(this.pos.x, this.pos.z, x * k, z * k);
        q.bloque = Math.hypot(r.x - this.pos.x, r.z - this.pos.z) < pas * 0.3;
        this.pos.x = r.x;
        this.pos.z = r.z;
      }
      if ((!avance && Math.abs(ecart) < 0.12) || q.t > 0.9) {
        this.approche = null;
        this.vitesse = 0;
        q.puis();
      }
    } else if (!this.assis) {
      // un geste des deux mains ou à genoux se fait sur place
      const f = this.avatar.immobile ? 0 : Math.hypot(axe.x, axe.y);
      const but = f * (course ? COURSE : MARCHE);
      this.vitesse = amortir(this.vitesse, but, but > this.vitesse ? 7 : 11, dt);
      if (f > 0.05) {
        // axe relatif à la caméra
        const a = Math.atan2(axe.x, axe.y);
        this.cap += ecartAngle(this.cap, lacet - a + Math.PI) * (1 - Math.exp(-11 * dt));
      }
      if (this.vitesse > 0.02) {
        const pas = this.vitesse * dt;
        const r = this.physique.deplacer(this.pos.x, this.pos.z, Math.sin(this.cap) * pas, Math.cos(this.cap) * pas);
        const reel = Math.hypot(r.x - this.pos.x, r.z - this.pos.z);
        this.pos.x = r.x;
        this.pos.z = r.z;
        // bloqué par un mur : l'animation ralentit au lieu de patiner
        if (dt > 0) this.vitesse = Math.min(this.vitesse, Math.max(reel / dt + 0.6, 0.25));
        this.dernierPas += reel;
        const foulee = this.vitesse > 2.4 ? 1.15 : 0.72;
        if (this.dernierPas > foulee) {
          this.dernierPas = 0;
          this.surPas(this.vitesse > 2.4);
        }
      }
    }
    this.avatar.etat(this.assis ? 'assis' : this.vitesse > 2.4 ? 'course' : this.vitesse > 0.15 ? 'marche' : 'repos', this.vitesse);
    this.avatar.objet.position.copy(this.pos);
    this.avatar.objet.rotation.y = this.cap;
    this.avatar.maj(dt);
  }
}
