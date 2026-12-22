import * as THREE from 'three';
import { amortir, borner, doux, ecartAngle } from '../noyau/outils';
import type { Joueur } from './joueur';
import type { Physique } from './physique';

export interface Pose {
  pos: THREE.Vector3;
  vise: THREE.Vector3;
}
const DISTANCE = 3.5, HAUTEUR = 1.8, EPAULE = 1.45;
/** Caméra à la troisième personne : 3,5 m derrière, 1,8 m de haut, jamais dans un mur. */
export class CameraSuivi {
  readonly camera = new THREE.PerspectiveCamera(56, 1, 0.08, 220);
  /** lacet : 0 = la caméra regarde vers le nord (-Z) */
  lacet = 0;
  tangage = Math.asin((HAUTEUR - EPAULE) / DISTANCE);
  private dist = DISTANCE;
  private fondu: { t: number; duree: number; pos: THREE.Vector3; q: THREE.Quaternion } | null = null;
  private fixe: Pose | null = null;
  private pivot = new THREE.Vector3();
  private repos = 0;
  private epaule = 0;
  /** 0 → 1 : le personnage s'efface quand la caméra est trop près */
  proximite = 0;
  constructor(private physique: Physique, private joueur: Joueur) {
    this.pivot.set(joueur.pos.x, EPAULE, joueur.pos.z);
  }
  cadrer(l: number, h: number): void {
    this.camera.aspect = l / h;
    // en portrait, l'angle vertical s'ouvre pour garder un champ horizontal confortable
    this.camera.fov = l < h ? borner(56 + (1 - l / h) * 36, 56, 76) : 56;
    this.camera.updateProjectionMatrix();
  }
  /** Transition douce vers le nouveau cadrage. */
  transition(duree = 0.6): void {
    this.fondu = { t: 0, duree, pos: this.camera.position.clone(), q: this.camera.quaternion.clone() };
  }
  viser(p: Pose | null, duree = 0.6): void {
    this.transition(duree);
    this.fixe = p;
  }
  get cinema(): boolean {
    return !!this.fixe;
  }
  tourner(dx: number, dy: number): void {
    if (this.fixe) return;
    if (dx || dy) this.repos = 0;
    this.lacet -= dx;
    this.tangage = borner(this.tangage + dy, -0.45, 1.05);
  }
  maj(dt: number): void {
    const c = this.camera;
    if (this.fixe) {
      c.position.copy(this.fixe.pos);
      c.lookAt(this.fixe.vise);
    } else {
      this.repos += dt;
      const j = this.joueur;
      // la caméra se replace doucement derrière le joueur qui marche
      if (j.vitesse > 0.5 && this.repos > 1.1) this.lacet += ecartAngle(this.lacet, j.cap - Math.PI) * (1 - Math.exp(-0.9 * dt)) * Math.abs(Math.cos(ecartAngle(this.lacet, j.cap - Math.PI) / 2));
      // dos au mur, la caméra passe au-dessus de l'épaule droite pour dégager la vue
      const but = this.dist < 2.6 && !j.assis ? (1 - this.dist / 2.6) * borner(this.camera.aspect * 0.62, 0.12, 1.1) : 0;
      this.epaule = amortir(this.epaule, but, 3, dt);
      const h = j.assis ? 1.22 : EPAULE;
      this.pivot.x = amortir(this.pivot.x, j.pos.x, 16, dt || 1);
      this.pivot.z = amortir(this.pivot.z, j.pos.z, 16, dt || 1);
      this.pivot.y = amortir(this.pivot.y, h, 6, dt || 1);
      const dir = new THREE.Vector3();
      const centre = this.pivot.clone();
      if (this.epaule > 0.01) {
        const droite = new THREE.Vector3(Math.cos(this.lacet), 0, -Math.sin(this.lacet));
        centre.addScaledVector(droite, Math.max(0, Math.min(this.epaule, this.physique.libre(this.pivot, droite, 0.9) - 0.1)));
      }
      const lancer = (t: number) => {
        dir.set(Math.sin(this.lacet) * Math.cos(t), Math.sin(t), Math.cos(this.lacet) * Math.cos(t));
        return this.physique.libre(centre, dir, DISTANCE);
      };
      let d = lancer(this.tangage);
      if (d < 2.4) {
        // un mur dans le dos : on prend un peu de hauteur plutôt que de coller au joueur
        const plus = this.tangage + (1 - d / 2.4) * 0.5;
        d = lancer(plus);
      }
      this.dist = d < this.dist ? d : amortir(this.dist, d, 4, dt || 1);
      c.position.copy(centre).addScaledVector(dir, this.dist);
      const regard = centre.clone().addScaledVector(dir, -2);
      // très près du joueur, on vise légèrement au-dessus de l'épaule
      regard.y += 0.12;
      c.lookAt(regard);
    }
    if (this.fondu) {
      const f = this.fondu;
      f.t = Math.min(1, f.t + dt / f.duree);
      const k = doux(f.t);
      c.position.lerpVectors(f.pos, c.position, k);
      c.quaternion.slerpQuaternions(f.q, c.quaternion, k);
      if (f.t >= 1) this.fondu = null;
    }
    this.proximite = this.fixe ? 0 : borner((1.0 - c.position.distanceTo(this.pivot)) / 0.35, 0, 1);
  }
}
