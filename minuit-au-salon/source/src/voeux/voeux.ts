import * as THREE from 'three';
import { emettre } from '../noyau/bus';
import { ecrireVoeu, lireVoeux, NB_EMPLACEMENTS, nouvelId, remplacerVoeux, supprimerVoeu, type Voeu } from '../noyau/memoire';
import type { Emplacement } from '../sapin/sapin';

const COTE = 256; // une carte = 256×256 dans l'atlas 4×4
export const claire = (c: string) => {
  const v = new THREE.Color(c);
  return v.r * 0.3 + v.g * 0.6 + v.b * 0.1 > 0.32;
};
/** Vœux : liste, sauvegarde, cartes accrochées (atlas unique, un seul ordre de dessin), carte portée. */
export class Voeux {
  readonly groupe = new THREE.Group();
  liste: Voeu[] = [];
  /** carte actuellement dans les mains */
  enMain: Voeu | null = null;
  readonly cartePortee: THREE.Mesh;
  private atlas = document.createElement('canvas');
  private tex: THREE.CanvasTexture;
  private cartes: THREE.InstancedMesh;
  private reperes: THREE.InstancedMesh;
  constructor(private places: Emplacement[]) {
    this.atlas.width = this.atlas.height = COTE * 4 + COTE; // 5e rang : carte portée
    this.tex = new THREE.CanvasTexture(this.atlas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    const g = new THREE.PlaneGeometry(0.17, 0.17).translate(0, -0.1, 0);
    const uvi = new THREE.InstancedBufferAttribute(new Float32Array(NB_EMPLACEMENTS * 2), 2);
    for (let i = 0; i < NB_EMPLACEMENTS; i++) uvi.setXY(i, (i % 4) / 5, 1 - (Math.floor(i / 4) + 1) / 5);
    g.setAttribute('uvi', uvi);
    const m = new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.75, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: this.tex, emissiveIntensity: 0.22 });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uvi;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uv / 5.0 + uvi; vEmissiveMapUv = vMapUv;');
    };
    this.cartes = new THREE.InstancedMesh(g, m, NB_EMPLACEMENTS);
    this.cartes.frustumCulled = false;
    this.groupe.add(this.cartes);
    // repères des places libres, visibles seulement quand on porte une carte
    const an = new THREE.RingGeometry(0.045, 0.062, 28);
    this.reperes = new THREE.InstancedMesh(an, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.72, 0.14), transparent: true, side: THREE.DoubleSide, depthWrite: false }), NB_EMPLACEMENTS);
    this.reperes.frustumCulled = false;
    this.reperes.visible = false;
    this.groupe.add(this.reperes);
    const gp = new THREE.PlaneGeometry(0.2, 0.2);
    const uv = gp.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 5, uv.getY(i) / 5);
    this.cartePortee = new THREE.Mesh(gp, new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.75, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: this.tex, emissiveIntensity: 0.15 }));
  }
  async charger(): Promise<void> {
    this.liste = await lireVoeux();
    this.redessiner();
  }
  sur(i: number): Voeu | undefined {
    return this.liste.find((v) => v.emplacement === i);
  }
  get accroches(): Voeu[] {
    return this.liste.filter((v) => v.emplacement !== null);
  }
  get complet(): boolean {
    return this.accroches.length >= NB_EMPLACEMENTS;
  }
  private async garder(v: Voeu): Promise<void> {
    this.redessiner();
    emettre('voeux');
    await ecrireVoeu(v);
  }
  /** Nouveau vœu : la carte arrive directement dans les mains. */
  async ecrire(texte: string, couleur: string, auteur: string): Promise<Voeu> {
    const v: Voeu = { id: nouvelId(), texte, couleur, auteur, cree: Date.now(), emplacement: null };
    this.liste.push(v);
    this.enMain = v;
    await this.garder(v);
    return v;
  }
  async modifier(v: Voeu, texte: string, couleur: string): Promise<void> {
    v.texte = texte;
    v.couleur = couleur;
    await this.garder(v);
  }
  async accrocher(v: Voeu, i: number): Promise<boolean> {
    if (this.sur(i)) return false;
    v.emplacement = i;
    if (this.enMain === v) this.enMain = null;
    await this.garder(v);
    return true;
  }
  async decrocher(v: Voeu): Promise<void> {
    v.emplacement = null;
    this.enMain = v;
    await this.garder(v);
  }
  prendre(v: Voeu | null): void {
    this.enMain = v && v.emplacement === null ? v : null;
    this.redessiner();
    emettre('voeux');
  }
  async supprimer(v: Voeu): Promise<void> {
    this.liste = this.liste.filter((q) => q !== v);
    if (this.enMain === v) this.enMain = null;
    this.redessiner();
    emettre('voeux');
    await supprimerVoeu(v.id);
  }
  async remplacer(l: Voeu[]): Promise<void> {
    this.liste = l;
    this.enMain = null;
    this.redessiner();
    emettre('voeux');
    await remplacerVoeux(l);
  }

  private dessinerCarte(v: Voeu, cx: number, cy: number): void {
    const x = this.atlas.getContext('2d')!;
    const encre = claire(v.couleur) ? '#2a1a10' : '#fbeed3';
    x.save();
    x.translate(cx, cy);
    x.fillStyle = v.couleur;
    x.fillRect(0, 0, COTE, COTE);
    x.strokeStyle = claire(v.couleur) ? '#9a6b22' : '#e6be6a';
    x.lineWidth = 4;
    x.strokeRect(11, 11, COTE - 22, COTE - 22);
    x.fillStyle = '#e6be6a';
    x.beginPath();
    x.arc(COTE / 2, 24, 7, 0, 7);
    x.fill();
    x.fillStyle = encre;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    // la taille du texte s'adapte à la longueur du vœu
    for (let t = 34; t >= 15; t -= 2) {
      x.font = `${t}px "Figtree Variable", sans-serif`;
      const lignes: string[] = [];
      let l = '';
      for (const mot of v.texte.split(/\s+/)) {
        let m = mot;
        while (x.measureText(m).width > 204) {
          let k = m.length - 1;
          while (k > 1 && x.measureText(m.slice(0, k)).width > 204) k--;
          if (l) lignes.push(l);
          l = '';
          lignes.push(m.slice(0, k));
          m = m.slice(k);
        }
        if (l && x.measureText(l + ' ' + m).width > 204) {
          lignes.push(l);
          l = m;
        } else l = l ? l + ' ' + m : m;
      }
      if (l) lignes.push(l);
      if (lignes.length * t * 1.2 <= 162 || t <= 16) {
        lignes.forEach((s, i) => x.fillText(s, COTE / 2, 126 + (i - (lignes.length - 1) / 2) * t * 1.2));
        break;
      }
    }
    if (v.auteur) {
      x.font = '20px Marcellus, serif';
      x.fillText(v.auteur, COTE / 2, 226);
    }
    x.restore();
  }
  redessiner(): void {
    const o = new THREE.Object3D();
    this.atlas.getContext('2d')!.clearRect(0, 0, this.atlas.width, this.atlas.height);
    this.places.forEach((p, i) => {
      const v = this.sur(i);
      if (v) this.dessinerCarte(v, (i % 4) * COTE, Math.floor(i / 4) * COTE);
      o.position.copy(p.pos);
      o.rotation.set(-0.12, Math.PI / 2 - p.angle, (i % 3) * 0.05 - 0.05, 'YXZ');
      o.scale.setScalar(v ? 1 : 0.0001);
      o.updateMatrix();
      this.cartes.setMatrixAt(i, o.matrix);
      o.scale.setScalar(v ? 0.0001 : 1);
      o.position.y -= 0.08;
      o.updateMatrix();
      this.reperes.setMatrixAt(i, o.matrix);
    });
    if (this.enMain) this.dessinerCarte(this.enMain, 0, COTE * 4);
    this.cartes.instanceMatrix.needsUpdate = this.reperes.instanceMatrix.needsUpdate = true;
    this.reperes.visible = !!this.enMain;
    this.tex.needsUpdate = true;
  }
  maj(t: number): void {
    if (this.reperes.visible) (this.reperes.material as THREE.MeshBasicMaterial).opacity = 0.45 + 0.35 * Math.sin(t * 3);
  }
}
