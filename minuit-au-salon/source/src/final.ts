import * as THREE from 'three';
import { emettre } from './noyau/bus';
import { borner, doux } from './noyau/outils';
import type { Sons } from './noyau/sons';
import type { CameraSuivi } from './joueur/camera';
import type { Feux } from './monde/feux';
import type { Sapin } from './sapin/sapin';

export const DUREES = { penombre: 2, vol: 8, etoile: 10, annonce: 12, camera: 24, feux: 34 } as const;

/** FINAL de minuit : pénombre 2 s → décorations qui volent 8 s → étoile → feux d'artifice → « Bonne année ». */
export class Final {
  /** variateur des lampes de la maison (1 = normal) */
  maison = 1;
  private t = -1;
  private paliers = 0;
  private libre = false;
  constructor(private sapin: Sapin, private feux: Feux, private sons: Sons, private camera: CameraSuivi, private annonce: (oui: boolean) => void) {
    feux.surExplosion = (d) => sons.feuArtifice(d);
  }
  get enCours(): boolean {
    return this.t >= 0;
  }
  get temps(): number {
    return this.t;
  }
  lancer(): void {
    this.t = 0;
    this.paliers = 0;
    this.libre = false;
    this.feux.arreter();
    this.annonce(false);
    this.sapin.plein = 0;
    this.sapin.etoileAllumee = 0;
    this.sapin.volFinal(0);
    const portrait = this.camera.camera.aspect < 1;
    this.camera.viser(portrait ? { pos: new THREE.Vector3(-1.7, 2.35, 4.3), vise: new THREE.Vector3(-2.15, 2.75, -5) } : { pos: new THREE.Vector3(1.6, 1.95, 3.9), vise: new THREE.Vector3(-1.55, 2.5, -4) }, 1.6);
    emettre('finalDebut');
  }
  /** Rend la caméra au joueur ; les feux d'artifice continuent. */
  passer(): void {
    if (!this.enCours || this.libre || this.t < DUREES.etoile) return;
    this.libre = true;
    this.camera.viser(null, 1.2);
    emettre('finalFin');
  }
  /** Arrêt immédiat (changement de date en mode test, par exemple). */
  annuler(): void {
    if (this.enCours && !this.libre) {
      this.camera.viser(null, 0.6);
      emettre('finalFin');
    }
    this.t = -1;
    this.maison = this.sapin.variateur = 1;
    this.feux.arreter();
    this.annonce(false);
  }
  maj(tScene: number, dt: number): void {
    if (this.t < 0) return;
    const avant = this.t;
    this.t += dt;
    const t = this.t, D = DUREES;
    const passe = (s: number) => avant < s && t >= s;
    // 0–2 s : la lumière baisse
    const nuit = doux(borner(t / D.penombre, 0, 1));
    const eveil = doux(borner((t - D.etoile) / 2.5, 0, 1));
    this.maison = 1 - 0.9 * nuit + 0.55 * eveil + 0.35 * doux(borner((t - D.camera) / 6, 0, 1));
    this.sapin.variateur = 1 - 0.85 * nuit * (1 - eveil);
    // 2–10 s : les dernières décorations rejoignent les branches
    if (t > D.penombre) {
      const k = borner((t - D.penombre) / D.vol, 0, 1);
      this.sapin.volFinal(k);
      const p = Math.floor(k * 22);
      if (p > this.paliers && k < 1) {
        this.paliers = p;
        this.sons.scintillement(k);
      }
      this.sapin.variateur = 0.15 + 0.35 * k * (1 - eveil) + 0.85 * eveil;
    }
    // 10 s : l'étoile s'allume, feux d'artifice
    this.sapin.etoileAllumee = doux(borner((t - D.etoile) / 0.7, 0, 1)) * (1 + 0.6 * Math.exp(-Math.max(0, t - D.etoile) * 1.4));
    this.sapin.plein = doux(borner((t - D.etoile) / 1.6, 0, 1));
    if (passe(D.etoile)) {
      this.sons.carillon();
      this.feux.lancer(tScene, D.feux - D.etoile);
    }
    if (passe(D.annonce)) this.annonce(true);
    if (passe(D.camera - 1)) this.annonce(false);
    if (passe(D.camera)) this.passer();
    if (t > D.feux) {
      this.t = -1;
      this.maison = this.sapin.variateur = 1;
      this.sapin.etoileAllumee = this.sapin.plein = 1;
    }
  }
}
