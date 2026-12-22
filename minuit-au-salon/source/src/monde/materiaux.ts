import * as THREE from 'three';
import type { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import type { NomMatiere } from './architecture';
import { matiereArchitecture } from './lumiere';

type Canal = 'd' | 'n' | 'a';
const FICHIERS: Record<string, string> = { parquet: 'dna', brique: 'dna', bois: 'dn', mur: 'n', velours: 'dn', plaid: 'dn', laine: 'n', neige: 'n', carrelage: 'dn' };

/** Bibliothèque des matières. Démarre en 1K puis passe en 2K sans recharger la page. */
export class Materiaux {
  readonly archi: Record<NomMatiere, THREE.MeshStandardMaterial>;
  readonly velours: THREE.MeshPhysicalMaterial;
  readonly plaid: THREE.MeshStandardMaterial;
  readonly tapis: THREE.MeshStandardMaterial;
  readonly noir: THREE.MeshStandardMaterial;
  private textures = new Map<string, THREE.Texture>();
  private taille = '';
  constructor(
    private ktx2: KTX2Loader,
    private base: string,
    private anisotropie: number,
  ) {
    const n = (v: number) => new THREE.Vector2(v, v);
    this.archi = {
      parquet: matiereArchitecture({ color: new THREE.Color(1.75, 1.42, 1.02), roughness: 0.62, normalScale: n(0.8), reflet: 1.1 }),
      mur: matiereArchitecture({ color: '#cdbb9d', roughness: 0.92, normalScale: n(0.7), reflet: 0.4 }),
      bois: matiereArchitecture({ color: new THREE.Color(0.56, 0.33, 0.17), roughness: 0.5, normalScale: n(0.7), reflet: 0.7 }),
      brique: matiereArchitecture({ color: new THREE.Color(1.75, 1.35, 1.15), roughness: 1, normalScale: n(1.2), reflet: 0.4 }),
      carrelage: matiereArchitecture({ color: '#f1e3d0', roughness: 0.42, normalScale: n(0.8), reflet: 0.6 }),
      cuisine: matiereArchitecture({ color: '#1f4a3a', roughness: 0.38, reflet: 0.6 }),
      pierre: matiereArchitecture({ color: '#cfc8bc', roughness: 0.28, reflet: 0.7 }),
    };
    this.velours = new THREE.MeshPhysicalMaterial({ color: '#a8393f', roughness: 0.85, sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color('#d8433f'), side: THREE.DoubleSide });
    this.plaid = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide });
    this.tapis = new THREE.MeshStandardMaterial({ roughness: 1, normalScale: n(0.9) });
    this.noir = new THREE.MeshStandardMaterial({ color: '#0d0d10', roughness: 0.42, metalness: 0.7 });
  }
  private async charger(nom: string, canal: Canal, taille: string, repetition: number): Promise<THREE.Texture> {
    const t = await this.ktx2.loadAsync(`${this.base}textures/${taille}/${nom}_${canal}.ktx2`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.setScalar(repetition);
    t.anisotropy = this.anisotropie;
    if (canal === 'd') t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  /** Charge un jeu de textures ('1k' ou '2k') puis remplace l'ancien d'un coup. */
  async textures_(taille: '1k' | '2k', progres?: (fait: number) => void): Promise<void> {
    if (this.taille === taille) return;
    const cibles: [string, THREE.MeshStandardMaterial, number][] = [
      ['parquet', this.archi.parquet, 1], ['mur', this.archi.mur, 1], ['bois', this.archi.bois, 1], ['brique', this.archi.brique, 1],
      ['carrelage', this.archi.carrelage, 1], ['velours', this.velours, 1], ['plaid', this.plaid, 1], ['laine', this.tapis, 6],
    ];
    let fait = 0;
    const total = cibles.reduce((s, c) => s + FICHIERS[c[0]].length, 0);
    const neuves = await Promise.all(cibles.flatMap(([nom, mat, rep]) => [...FICHIERS[nom]].map(async (c) => {
      const t = await this.charger(nom, c as Canal, taille, rep);
      progres?.(++fait / total);
      return { nom, mat, c, t };
    })));
    for (const { nom, mat, c, t } of neuves) {
      const cle = nom + c;
      this.textures.get(cle)?.dispose();
      this.textures.set(cle, t);
      if (c === 'd') mat.map = t;
      if (c === 'n') mat.normalMap = t;
      if (c === 'a') mat.roughnessMap = mat.aoMap = t;
      mat.needsUpdate = true;
    }
    this.taille = taille;
  }
  neige(): Promise<THREE.Texture> {
    return this.charger('neige', 'n', '1k', 1);
  }
}
